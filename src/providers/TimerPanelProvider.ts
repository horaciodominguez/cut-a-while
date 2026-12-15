import * as vscode from 'vscode';
import { todayWorkSessions } from '../core/utils/time.js';
import {
  playHostCompletionSound,
  resolveCompletionSoundRoute,
  resolvePreviewSoundRoute,
} from '../hostSound.js';
import { isWebviewToHostMessage, type HostToWebviewMessage } from '../shared/messages.js';
import { TimerManager } from '../timer/timerManager.js';

export class TimerPanelProvider implements vscode.WebviewViewProvider, vscode.Disposable {
  public static readonly viewType = 'cut-a-while.timerPanel';

  private webviewView: vscode.WebviewView | undefined;
  private webviewReady = false;
  private pendingOpenStats = false;
  private timer: TimerManager;
  private extensionUri: vscode.Uri;
  private readonly disposables: vscode.Disposable[] = [];
  private todayCountCache: number | null = null;

  constructor(extensionUri: vscode.Uri, timer: TimerManager) {
    this.extensionUri = extensionUri;
    this.timer = timer;
    // Sound must work even if the panel was never opened this session.
    this.disposables.push(
      this.timer.onDidCompleteCycle((type) => this.postPlaySound(type)),
      this.timer.onDidCompleteCycle((type) => {
        if (type === 'work') this.todayCountCache = null;
      }),
    );
  }

  dispose() {
    for (const d of this.disposables) d.dispose();
    this.disposables.length = 0;
  }

  isPanelVisible(): boolean {
    return !!this.webviewView?.visible;
  }

  openStats() {
    this.pendingOpenStats = true;
    if (!this.webviewView) return;
    try {
      this.webviewView.show?.(true);
    } catch {
      return;
    }
    if (this.webviewReady) this.flushOpenStats();
  }

  private flushOpenStats() {
    if (!this.pendingOpenStats || !this.webviewReady) return;
    this.pendingOpenStats = false;
    this.post({ command: 'openStats' });
  }

  resolveWebviewView(webviewView: vscode.WebviewView) {
    this.webviewView = webviewView;

    webviewView.webview.options = {
      enableScripts: true,
      localResourceRoots: [this.extensionUri],
    };

    webviewView.webview.html = this.getWebviewHtml(webviewView.webview);

    const messageDisposable = webviewView.webview.onDidReceiveMessage((message: unknown) => {
      if (!isWebviewToHostMessage(message)) return;
      switch (message.command) {
        case 'start':
          this.timer.start(message.task);
          break;
        case 'pause':
          this.timer.pause();
          break;
        case 'resume':
          this.timer.resume();
          break;
        case 'stop':
          this.timer.stop();
          break;
        case 'confirmStop':
          void this.confirmStop().catch(() => {});
          break;
        case 'reset':
          this.timer.reset();
          break;
        case 'confirmReset':
          void this.confirmReset().catch(() => {});
          break;
        case 'setTask':
          this.timer.setTask(message.task);
          break;
        case 'getState':
          this.webviewReady = true;
          this.postState();
          this.flushOpenStats();
          break;
        case 'getSettings':
          this.postSettings();
          break;
        case 'updateSetting':
          void this.updateSetting(message.key, message.value).catch(() => {
            void vscode.window.showErrorMessage('Cut a While: could not save setting');
          });
          break;
        case 'skipBreak':
          this.timer.skipBreak();
          break;
        case 'getSessions':
          this.postSessions();
          break;
        case 'getTodos':
          this.postTodos();
          break;
        case 'getProjectFocus':
          this.postProjectFocus();
          break;
        case 'addTodo':
          void this.handleAddTodo(message.text).catch(() => {});
          break;
        case 'toggleTodo':
          void this.handleToggleTodo(message.id).catch(() => {});
          break;
        case 'deleteTodo':
          void this.handleDeleteTodo(message.id).catch(() => {});
          break;
        case 'clearCompleted':
          void this.handleClearCompleted().catch(() => {});
          break;
        case 'previewSound':
          this.previewSound(message.theme, message.type === 'work' ? 'work' : 'break');
          break;
      }
    });

    const stateDisposable = this.timer.onDidChangeState(() => this.postState());
    const configDisposable = vscode.workspace.onDidChangeConfiguration((e) => {
      if (e.affectsConfiguration('cut-a-while')) {
        this.postSettings();
      }
      if (e.affectsConfiguration('cut-a-while.workDuration')) {
        this.timer.syncIdleDuration();
      }
    });
    webviewView.onDidDispose(() => {
      messageDisposable.dispose();
      stateDisposable.dispose();
      configDisposable.dispose();
      this.webviewReady = false;
      this.webviewView = undefined;
    });
    this.postState();
  }

  private post(message: HostToWebviewMessage) {
    this.webviewView?.webview.postMessage(message);
  }

  private postPlaySound(type: 'work' | 'break') {
    const config = vscode.workspace.getConfiguration('cut-a-while');
    const theme = config.get<string>('soundTheme', 'bell');
    const hasWebview = !!this.webviewView?.webview;
    const route = resolveCompletionSoundRoute({
      enabled: config.get<boolean>('sound.enabled', true),
      platform: process.platform,
      hasWebview,
      panelVisible: this.webviewView?.visible ?? false,
    });

    if (route === 'silent') return;
    if (route === 'host' || route === 'both') {
      playHostCompletionSound(type, theme);
    }
    if (route === 'webview' || route === 'both') {
      try {
        this.post({ command: 'playSound', type, theme });
      } catch {
        if (route !== 'both') playHostCompletionSound(type, theme);
      }
    }
  }

  /** Theme picker preview — always audible; on Windows matches completion (host beep). */
  private previewSound(theme = 'bell', type: 'work' | 'break' = 'break') {
    const route = resolvePreviewSoundRoute(process.platform, !!this.webviewView?.webview);
    if (route === 'host') {
      playHostCompletionSound(type, theme);
      return;
    }
    try {
      this.post({ command: 'playSound', type, theme, preview: true });
    } catch {
      playHostCompletionSound(type, theme);
    }
  }

  private postState() {
    if (!this.webviewView) return;
    try {
      const state = this.timer.getState();
      if (this.todayCountCache === null) {
        this.todayCountCache = todayWorkSessions(this.timer.getSessions()).length;
      }
      this.post({ command: 'stateUpdate', ...state, todayCount: this.todayCountCache });
    } catch {
      // Webview disposed — ignore
    }
  }

  private postSettings() {
    if (!this.webviewView) return;
    try {
      const config = vscode.workspace.getConfiguration('cut-a-while');
      this.post({
        command: 'settingsUpdate',
        settings: {
          workDuration: config.get<number>('workDuration', 25),
          breakDuration: config.get<number>('breakDuration', 5),
          longBreakDuration: config.get<number>('longBreakDuration', 15),
          longBreakInterval: config.get<number>('longBreakInterval', 4),
          autoStart: config.get<boolean>('autoStart', true),
          autoPause: config.get<boolean>('autoPause', true),
          soundEnabled: config.get<boolean>('sound.enabled', true),
          soundTheme: config.get<string>('soundTheme', 'bell'),
          zenMode: config.get<boolean>('zenMode', false),
          accent: config.get<string>('theme.accent', 'blue'),
          statusBarAlignment: config.get<string>('statusBarAlignment', 'right'),
          seasonalTheme: config.get<boolean>('seasonalTheme', true),
          platform: process.platform,
        },
      });
    } catch {
      // Webview disposed — ignore
    }
  }

  private postSessions() {
    if (!this.webviewView) return;
    try {
      const sessions = this.timer.getSessions();
      this.post({ command: 'sessionsUpdate', sessions });
    } catch {
      // Webview disposed — ignore
    }
  }

  private postTodos() {
    if (!this.webviewView) return;
    try {
      const todos = this.timer.getTodos();
      this.post({ command: 'todosUpdate', todos });
    } catch {
      // Webview disposed — ignore
    }
  }

  private async handleAddTodo(text: string) {
    await this.timer.addTodo(text);
    this.postTodos();
  }

  private async handleToggleTodo(id: string) {
    await this.timer.toggleTodo(id);
    this.postTodos();
  }

  private async handleDeleteTodo(id: string) {
    await this.timer.deleteTodo(id);
    this.postTodos();
  }

  private async handleClearCompleted() {
    await this.timer.clearCompletedTodos();
    this.postTodos();
  }

  private postProjectFocus() {
    if (!this.webviewView) return;
    try {
      const data = this.timer.getProjectFocusTimes();
      this.post({ command: 'projectFocusUpdate', projects: data });
    } catch {
      // Webview disposed — ignore
    }
  }

  private async confirmStop() {
    const action = await vscode.window.showWarningMessage(
      'Cut a While: Stop this session? This stretch is discarded. Start begins a full focus again. Pomodoros in this cycle stay.',
      { modal: true },
      'Stop',
    );
    if (action === 'Stop') {
      this.timer.stop();
    }
  }

  private async confirmReset() {
    await vscode.commands.executeCommand('cut-a-while.reset');
  }

  private async updateSetting(key: string, value: unknown) {
    const configKey = `cut-a-while.${this.configKeyMap(key)}`;
    await vscode.workspace.getConfiguration().update(configKey, value, vscode.ConfigurationTarget.Global);
  }

  private configKeyMap(key: string): string {
    const map: Record<string, string> = {
      workDuration: 'workDuration',
      breakDuration: 'breakDuration',
      longBreakDuration: 'longBreakDuration',
      longBreakInterval: 'longBreakInterval',
      autoStart: 'autoStart',
      autoPause: 'autoPause',
      soundEnabled: 'sound.enabled',
      soundTheme: 'soundTheme',
      zenMode: 'zenMode',
      accent: 'theme.accent',
      statusBarAlignment: 'statusBarAlignment',
      seasonalTheme: 'seasonalTheme',
    };
    return map[key] || key;
  }

  private getWebviewHtml(webview: vscode.Webview): string {
    const assetsPath = vscode.Uri.joinPath(this.extensionUri, 'out', 'webview');

    const scriptUri = webview.asWebviewUri(
      vscode.Uri.joinPath(assetsPath, 'assets', 'index.js'),
    );
    const styleUri = webview.asWebviewUri(
      vscode.Uri.joinPath(assetsPath, 'assets', 'index.css'),
    );

    return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <link rel="stylesheet" href="${styleUri}">
  <title>Cut a While</title>
</head>
<body>
  <div id="root"></div>
  <script type="module" src="${scriptUri}"></script>
</body>
</html>`;
  }
}
