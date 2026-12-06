import { cancelJob, getCurrentJob, startJob, type Frame, type JobError, type JobSnapshot, type Stage, type StartJob } from './api';

const VERB: Record<Stage['name'], string> = {
  download: 'Downloading',
  transcribe: 'Transcribing',
  frames: 'Analyzing screens',
  write: 'Writing',
};

/** The current Job, kept live from the server's event stream. */
class JobStore {
  current = $state<JobSnapshot | null>(null);
  #source: EventSource | null = null;

  /** What a running Job is doing now, e.g. "Transcribing 42%"; null when no Job runs. */
  get status() {
    if (this.current?.status !== 'running') return null;
    const stage = this.current.stages.find((s) => s.status === 'running');
    if (!stage) return null;
    const pct = Math.round(stage.progress * 100);
    return { text: pct > 0 ? `${VERB[stage.name]} ${pct}%` : VERB[stage.name], pct };
  }

  async load() {
    this.current = await getCurrentJob();
    if (this.current?.status === 'running') this.#follow();
  }

  /** Forgets the finished Job when its Library entry is deleted. */
  forget(videoId: string) {
    if (this.current?.videoId === videoId && this.current.status !== 'running') this.current = null;
  }

  async start(body: StartJob) {
    this.current = await startJob(body);
    this.#follow();
  }

  /** Resolves once the Job has stopped; the Stages it finished stay in the Library. Even when the
   * cancel fails (the Job had already ended), the page shows the server's state afterwards. */
  async cancel() {
    try {
      await cancelJob();
    } finally {
      this.#source?.close();
      this.current = await getCurrentJob();
    }
  }

  #stage(name: Stage['name']) {
    return this.current!.stages.find((s) => s.name === name)!;
  }

  #follow() {
    this.#source?.close();
    const source = (this.#source = new EventSource('/api/jobs/current/events'));
    // Only events the server sent carry data; a dropped connection fires a bare "error" event.
    const on = <T>(event: string, handle: (data: T) => void) =>
      source.addEventListener(event, (e) => {
        if (e instanceof MessageEvent) handle(JSON.parse(e.data as string));
      });
    source.addEventListener('error', (e) => {
      // The browser reconnects by itself unless the server refused, e.g. it restarted and has no
      // Job any more: then read what is there now.
      if (!(e instanceof MessageEvent) && source.readyState === EventSource.CLOSED && this.#source === source)
        this.load().catch(() => {});
    });

    // A reconnect that missed the Job's end gets a finished snapshot: stop following there.
    on<JobSnapshot>('snapshot', (job) => {
      this.current = job;
      if (job.status !== 'running') source.close();
    });
    on<{ stage: Stage['name']; status: Stage['status'] }>('stage', (e) => {
      this.#stage(e.stage).status = e.status;
    });
    on<{ stage: Stage['name']; progress: number }>('progress', (e) => {
      this.#stage(e.stage).progress = e.progress;
    });
    on<{ language: string }>('language', (e) => (this.current!.language = e.language));
    on('no_speech', () => (this.current!.noSpeech = true));
    on<Frame[]>('frames', (frames) => (this.current!.frames = frames));
    on<{ text: string }>('article', (e) => (this.current!.article += e.text));
    on('done', () => {
      this.current!.status = 'done';
      source.close();
    });
    on('cancelled', async () => {
      source.close();
      this.current = await getCurrentJob(); // the stopped Stages went back to waiting
    });
    on<JobError>('error', (error) => {
      this.current!.status = 'failed';
      this.current!.error = error;
      this.#stage(error.stage).status = 'failed';
      source.close();
    });
  }
}

export const job = new JobStore();
