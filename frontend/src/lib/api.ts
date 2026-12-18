export type StageName = 'download' | 'transcribe' | 'frames' | 'write';
/** How each Stage is named in the page. */
export const STAGE_LABELS: Record<StageName, string> = {
  download: 'Download',
  transcribe: 'Transcribe',
  frames: 'Analyze screens',
  write: 'Write article',
};

export type StageStatus = 'waiting' | 'running' | 'done' | 'failed';

export interface Stage {
  name: StageName;
  status: StageStatus;
  progress: number;
}

export interface JobError {
  stage: StageName;
  code: string;
  message: string;
}

export interface Frame {
  index: number;
  file: string;
  time: number;
}

export interface JobSnapshot {
  videoId: string;
  kind: 'new' | 'resume' | 'regenerate';
  status: 'running' | 'done' | 'failed' | 'cancelled';
  stages: Stage[];
  frames: Frame[];
  noSpeech: boolean;
  language: string | null;
  article: string;
  error: JobError | null;
}

export class ApiError extends Error {
  constructor(
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, init);
  const body = response.status === 204 ? undefined : await response.json();
  if (!response.ok) throw new ApiError(body.error?.code ?? 'failed', body.error?.message ?? response.statusText);
  return body as T;
}

export interface Preview {
  videoId: string;
  title: string;
  channel: string;
  duration: number;
  thumbnail: string;
  estimate: { minutes: number; costUsd: number } | null;
  library: { state: EntryState; nextStage: StageName | null } | null;
}

export const getPreview = (url: string, signal: AbortSignal) =>
  request<Preview>(`/api/preview?url=${encodeURIComponent(url)}`, { signal });

/** A new Video by its link, or Resume or Regenerate for a Library entry. */
export type StartJob = { url: string } | { videoId: string; action: 'resume' | 'regenerate' };

export const startJob = (body: StartJob) =>
  request<JobSnapshot>('/api/jobs', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });

export const cancelJob = () => request<JobSnapshot>('/api/jobs/current', { method: 'DELETE' });

export const getCurrentJob = () => request<JobSnapshot | null>('/api/jobs/current');

export const getHealth = () => request<{ anthropicCredentials: boolean }>('/api/health');

export type EntryState = 'incomplete' | 'partial' | 'complete';

export interface LibraryEntry {
  videoId: string;
  title: string;
  channel: string;
  duration: number;
  thumbnail: string;
  state: EntryState;
  /** The first Stage whose output is not on disk, null once the Article exists. */
  nextStage: StageName | null;
  active: boolean;
}

export interface LibraryDetail extends LibraryEntry {
  article: string;
  /** The Article language the Writer named, as an ISO 639-1 code. */
  language: string | null;
  frames: Frame[];
  partial: boolean;
  visualsOnly: boolean;
  /** Roughly what a Regenerate costs in Claude usage. */
  regenerateCostUsd: number;
}

export const getLibrary = (q: string) => request<LibraryEntry[]>(`/api/library?q=${encodeURIComponent(q)}`);

export const getEntry = (videoId: string) => request<LibraryDetail>(`/api/library/${videoId}`);

export const deleteEntry = (videoId: string) => request<void>(`/api/library/${videoId}`, { method: 'DELETE' });
