export type StageName = 'download' | 'transcribe' | 'frames' | 'write';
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
  status: 'running' | 'done' | 'failed';
  stages: Stage[];
  frames: Frame[];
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
  const body = await response.json();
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
}

export const getPreview = (url: string, signal: AbortSignal) =>
  request<Preview>(`/api/preview?url=${encodeURIComponent(url)}`, { signal });

export const startJob = (url: string) =>
  request<JobSnapshot>('/api/jobs', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ url }),
  });

export const getCurrentJob = () => request<JobSnapshot | null>('/api/jobs/current');

export const getHealth = () => request<{ anthropicCredentials: boolean }>('/api/health');
