import * as vscode from 'vscode';
import { TimerManager } from './timer/timerManager.js';
import { StorageManager } from './storage/store.js';

/** Accumulates focus time per workspace folder name only when a work cycle completes. */
export class ProjectFocusTracker implements vscode.Disposable {
  private storage: StorageManager;
  private currentProject = '';
  private subscriptions: vscode.Disposable[] = [];

  constructor(timer: TimerManager, storage: StorageManager) {
    this.storage = storage;

    this.updateProject();
    this.subscriptions.push(
      timer.onDidCompleteCycle((type) => {
        if (type !== 'work') return;
        const duration = timer.getState().totalTime;
        // totalTime after work completion is already the break length; use last session.
        const sessions = timer.getSessions();
        const last = sessions[sessions.length - 1];
        const seconds = last?.type === 'work' ? last.duration : duration;
        this.accumulate(seconds);
      }),
      vscode.workspace.onDidChangeWorkspaceFolders(() => this.updateProject()),
    );
  }

  private updateProject() {
    const folder = vscode.workspace.workspaceFolders?.[0];
    this.currentProject = folder?.name ?? '';
  }

  private accumulate(seconds: number) {
    if (!this.currentProject || seconds <= 0) return;
    const data = this.storage.get<Record<string, number>>('projectFocus', {});
    data[this.currentProject] = (data[this.currentProject] || 0) + seconds;
    void this.storage.set('projectFocus', data).catch(() => {});
  }

  dispose() {
    for (const disposable of this.subscriptions) {
      disposable.dispose();
    }
    this.subscriptions = [];
  }
}
