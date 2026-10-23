import * as vscode from 'vscode';
import { isLongBreakPhase, sessionsUntilLongBreak, todayWorkSessions } from './core/utils/time.js';
import { TimerManager, type TimerState } from './timer/timerManager.js';

const STATE_ICONS: Record<string, string> = {
  idle: '$(watch)',
  running: '$(play-circle)',
  paused: '$(debug-pause)',
  break: '$(coffee)',
};

const PRIORITY = 100;

export class StatusBarManager implements vscode.Disposable {
  private item: vscode.StatusBarItem;
  private timer: TimerManager;
  private stateDisposable: vscode.Disposable;
  private configDisposable: vscode.Disposable;
  private currentAlignment: string = 'right';
  private lastTooltipKey = '';

  constructor(timer: TimerManager) {
    this.timer = timer;
    this.item = this.createItem(vscode.StatusBarAlignment.Right);
    this.stateDisposable = timer.onDidChangeState((state) => this.update(state));

    this.configDisposable = vscode.workspace.onDidChangeConfiguration((e) => {
      if (e.affectsConfiguration('cut-a-while.statusBarAlignment')) {
        this.applyAlignment();
      }
    });
  }

  init() {
    this.item.show();
    this.update(this.timer.getState());
  }

  private createItem(alignment: vscode.StatusBarAlignment): vscode.StatusBarItem {
    const item = vscode.window.createStatusBarItem('cut-a-while.timer', alignment, PRIORITY);
    item.name = 'Cut a While';
    item.command = 'cut-a-while.toggle';
    item.text = '$(watch) 00:00';
    item.accessibilityInformation = { label: 'Cut a While timer', role: 'button' };
    return item;
  }

  private applyAlignment() {
    const config = vscode.workspace.getConfiguration('cut-a-while');
    const align = config.get<string>('statusBarAlignment', 'right');
    if (align === this.currentAlignment) return;

    this.currentAlignment = align;
    const alignment = align === 'left'
      ? vscode.StatusBarAlignment.Left
      : vscode.StatusBarAlignment.Right;

    this.lastTooltipKey = '';
    this.item.dispose();
    this.item = this.createItem(alignment);
    this.item.show();
    this.update(this.timer.getState());
  }

  private update(state: TimerState) {
    const timeFormatted = this.formatTime(state.timeLeft);
    const icon = STATE_ICONS[state.status] || '$(watch)';

    this.item.text = `${icon} ${timeFormatted}`;
    this.item.backgroundColor = state.status === 'running'
      ? new vscode.ThemeColor('statusBarItem.prominentBackground')
      : undefined;
    this.item.accessibilityInformation = {
      label: `Cut a While ${timeFormatted}, ${state.status}`,
      role: 'button',
    };

    const tooltipKey = `${state.status}|${state.cycleType}|${state.completedSessions}`;
    if (tooltipKey === this.lastTooltipKey) return;
    this.lastTooltipKey = tooltipKey;

    const sessions = state.completedSessions;
    const interval = vscode.workspace.getConfiguration('cut-a-while').get<number>('longBreakInterval', 4);
    const longBreak = isLongBreakPhase(sessions, interval, state.cycleType);
    const cycleLabel = longBreak ? 'Long break' : state.cycleType === 'work' ? 'Focus' : 'Break';
    const untilLongBreak = longBreak
      ? 'Long break'
      : `${sessionsUntilLongBreak(sessions, interval)} until long break`;
    const today = todayWorkSessions(this.timer.getSessions()).length;

    const tip = new vscode.MarkdownString(
      `**Cut a While** — ${cycleLabel}\n\n` +
        `This cycle: ${sessions} · ${untilLongBreak}\n\n` +
        `Today: ${today} pomodoro${today !== 1 ? 's' : ''}\n\n` +
        `Click to start/pause · [Open panel](command:cut-a-while.showPanel)`,
      true,
    );
    tip.isTrusted = { enabledCommands: ['cut-a-while.showPanel'] };
    this.item.tooltip = tip;
  }

  private formatTime(seconds: number): string {
    const m = Math.floor(seconds / 60);
    const s = seconds % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }

  dispose() {
    this.stateDisposable.dispose();
    this.configDisposable.dispose();
    this.item.dispose();
  }
}
