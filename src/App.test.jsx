import { readFileSync } from 'node:fs';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import App from './App.jsx';

describe('AutoReplyConsole', () => {
  test('shows the operations page with service status, config pane, and a 200-log window', () => {
    render(<App />);

    expect(screen.getByTestId('app-shell')).toHaveAttribute('data-theme', 'moss-control');
    expect(screen.queryByRole('heading', { name: '运行台' })).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: '运行概览' })).not.toBeInTheDocument();
    expect(screen.queryByLabelText('关键指标')).not.toBeInTheDocument();
    expect(screen.getByTestId('ops-workbench')).toHaveAttribute('data-layout', 'single-screen');
    expect(screen.getByText('数字生命')).toBeInTheDocument();
    expect(screen.queryByText('数字生命自动回复体')).not.toBeInTheDocument();
    expect(screen.queryByText('会话记忆 / agent 回复 / 运行态')).not.toBeInTheDocument();
    expect(screen.queryByLabelText('主导航')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '运行台' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '配置台' })).not.toBeInTheDocument();
    const topStatus = within(screen.getByTestId('topbar')).getByLabelText('数字生命运行态');
    expect(topStatus).toHaveAttribute(
      'data-density',
      'compact'
    );
    expect(within(screen.getByTestId('ops-workbench')).queryByLabelText('数字生命运行态')).not.toBeInTheDocument();
    expect(within(topStatus).queryByText('默认工作区')).not.toBeInTheDocument();
    expect(within(topStatus).getByText('自动回复服务')).toBeInTheDocument();
    expect(within(topStatus).getByText('运行')).toBeInTheDocument();
    expect(within(topStatus).getByText('WeLinkCLI')).toBeInTheDocument();
    expect(within(topStatus).getByText('认证')).toBeInTheDocument();
    expect(within(topStatus).getByText('CodeAgent')).toBeInTheDocument();
    expect(within(topStatus).getByText('正常')).toBeInTheDocument();
    expect(within(topStatus).getByLabelText('自动回复服务：运行中')).toBeInTheDocument();
    expect(within(topStatus).getByLabelText('WeLinkCLI：已认证')).toBeInTheDocument();
    expect(within(topStatus).getByLabelText('CodeAgent：连接正常')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '导入配置' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '导出配置' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '暂停滚动' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: '暂停自动回复' })).toHaveClass('brand-control');
    expect(screen.getByRole('button', { name: '暂停自动回复' })).toHaveAttribute('aria-pressed', 'false');

    const opsLayout = screen.getByTestId('ops-workbench').querySelector('.ops-layout');
    expect(opsLayout.firstElementChild).toHaveClass('log-pane');
    expect(opsLayout.lastElementChild).toHaveClass('config-pane');

    expect(screen.queryByRole('heading', { name: '关注会话' })).not.toBeInTheDocument();
    expect(screen.queryByTestId('watchlist')).not.toBeInTheDocument();
    expect(screen.getByText('配置台')).toBeInTheDocument();
    expect(screen.queryByText('config.json')).not.toBeInTheDocument();
    expect(screen.queryByText('4 个对象生效')).not.toBeInTheDocument();
    expect(screen.queryByText('1 个使用默认 skill')).not.toBeInTheDocument();
    expect(screen.queryByText('校验提醒 1 条')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '校验路由' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '保存配置' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: '保存' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: '全局规则' })).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: '启动规则' })).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: '默认回复能力' })).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: '会话' })).toBeInTheDocument();
    expect(screen.getByText('产品推进群')).toBeInTheDocument();
    expect(screen.getByText('group:9283771')).toBeInTheDocument();
    expect(screen.getByLabelText('默认使用的 skill')).toHaveValue('通用回复 skill');
    expect(screen.getByLabelText('回复后缀')).toHaveValue('');
    expect(screen.getByLabelText('回复后缀')).toHaveAttribute('placeholder', '不填写则不追加');
    expect(screen.getByRole('switch', { name: '日志持久化' })).toHaveAttribute('aria-checked', 'true');

    expect(screen.getByTestId('log-window-summary')).toHaveTextContent('最近 200 条');
    expect(screen.getAllByTestId('log-row')).toHaveLength(200);
    expect(screen.queryByText('来源')).not.toBeInTheDocument();
    expect(screen.queryByPlaceholderText(/source/)).not.toBeInTheDocument();
  });

  test('uses the brand control to pause and resume automatic replies', async () => {
    const user = userEvent.setup();
    render(<App />);

    const pauseControl = screen.getByRole('button', { name: '暂停自动回复' });
    expect(pauseControl).toHaveClass('brand-control');

    await user.click(pauseControl);

    const startControl = screen.getByRole('button', { name: '启动自动回复' });
    expect(startControl).toHaveAttribute('aria-pressed', 'true');
    const topStatus = within(screen.getByTestId('topbar')).getByLabelText('数字生命运行态');
    expect(within(topStatus).getByText('暂停')).toBeInTheDocument();
    expect(within(topStatus).getByLabelText('自动回复服务：已暂停')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '暂停自动回复' })).not.toBeInTheDocument();

    await user.click(startControl);

    expect(screen.getByRole('button', { name: '暂停自动回复' })).toHaveAttribute('aria-pressed', 'false');
    expect(within(topStatus).getByText('运行')).toBeInTheDocument();
    expect(within(topStatus).getByLabelText('自动回复服务：运行中')).toBeInTheDocument();
  });

  test('renders log rows without divider lines between entries', () => {
    const styles = readFileSync(`${process.cwd()}/src/styles.css`, 'utf8');
    const logRowRules = [...styles.matchAll(/(?:^|\n)\.log-row\s*\{[^}]*\}/g)].map(
      (match) => match[0]
    );
    const logRowRule = logRowRules.at(-1) ?? '';
    const logGridRule = styles.match(/(?:^|\n)\.log-header,\n\.log-row\s*\{[^}]*\}/)?.[0] ?? '';
    const levelRule = styles.match(/(?:^|\n)\.level\s*\{[^}]*\}/)?.[0] ?? '';
    const messageRule = styles.match(/(?:^|\n)\.message\s*\{[^}]*\}/)?.[0] ?? '';

    expect(logRowRule).toContain('border-bottom: 0;');
    expect(logRowRule).not.toMatch(/border-bottom:\s*1px/);
    expect(logGridRule).toContain('grid-template-columns: 76px 58px minmax(0, 1fr);');
    expect(levelRule).toContain('min-width: 52px;');
    expect(levelRule).toContain('font-size: 10px;');
    expect(messageRule).toContain('white-space: normal;');
    expect(messageRule).toContain('overflow-wrap: anywhere;');
  });

  test('uses a white MOSS-inspired operations palette with a restrained control-grid treatment', () => {
    const styles = readFileSync(`${process.cwd()}/src/styles.css`, 'utf8');
    const rootRule = styles.match(/:root\s*\{[^}]*\}/)?.[0] ?? '';
    const bodyRule = styles.match(/body\s*\{[^}]*\}/)?.[0] ?? '';
    const topbarRule = styles.match(/(?:^|\n)\.topbar\s*\{[^}]*\}/)?.[0] ?? '';
    const topStatusRule = styles.match(/(?:^|\n)\.top-status\s*\{[^}]*\}/)?.[0] ?? '';
    const runtimeOptionsRule = styles.match(/(?:^|\n)\.runtime-options\s*\{[^}]*\}/)?.[0] ?? '';
    const replyTimingRule = styles.match(/(?:^|\n)\.reply-timing\s*\{[^}]*\}/)?.[0] ?? '';
    const controlLabelRules = [...styles.matchAll(/(?:^|\n)\.control-label\s*\{[^}]*\}/g)].map(
      (match) => match[0]
    );
    const controlLabelRule = controlLabelRules.at(-1) ?? '';
    const brandMarkRule = styles.match(/(?:^|\n)\.brand-mark::after\s*\{[^}]*\}/)?.[0] ?? '';
    const dangerRule = styles.match(/button\.danger\s*\{[^}]*\}/)?.[0] ?? '';

    expect(rootRule).toContain('--paper: #F6F8FA;');
    expect(rootRule).toContain('--surface: #FFFFFF;');
    expect(rootRule).toContain('--moss-red: #B72A32;');
    expect(rootRule).toContain('--jade: #098D64;');
    expect(bodyRule).toContain('background: var(--paper);');
    expect(topbarRule).toContain('grid-template-columns: auto minmax(0, 1fr) auto;');
    expect(topStatusRule).toContain('justify-self: end;');
    expect(runtimeOptionsRule).toContain('grid-template-columns: 1fr;');
    expect(replyTimingRule).toContain('grid-template-columns: 64px minmax(112px, auto) 118px;');
    expect(controlLabelRule).toContain('white-space: nowrap;');
    expect(styles).toContain('.app-shell::before');
    expect(brandMarkRule).toContain('#F05B55');
    expect(dangerRule).toContain('rgba(183, 42, 50, 0.08)');
  });

  test('pauses log following when the user scrolls away from the bottom and resumes at the bottom', async () => {
    render(<App />);

    const logWindow = screen.getByTestId('log-window');
    Object.defineProperty(logWindow, 'scrollHeight', {
      configurable: true,
      value: 2000
    });
    Object.defineProperty(logWindow, 'clientHeight', {
      configurable: true,
      value: 400
    });
    Object.defineProperty(logWindow, 'scrollTop', {
      configurable: true,
      value: 900,
      writable: true
    });

    expect(logWindow).toHaveAttribute('data-auto-scroll', 'following');

    fireEvent.scroll(logWindow);

    await waitFor(() => {
      expect(logWindow).toHaveAttribute('data-auto-scroll', 'paused');
    });

    logWindow.scrollTop = 1600;
    fireEvent.scroll(logWindow);

    await waitFor(() => {
      expect(logWindow).toHaveAttribute('data-auto-scroll', 'following');
    });
  });

  test('loads older logs when requested without dropping the current log window', async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.click(screen.getByRole('button', { name: '加载更早日志' }));

    expect(screen.getByTestId('log-window-summary')).toHaveTextContent('已加载 400 条');
    expect(screen.getAllByTestId('log-row')).toHaveLength(400);
    expect(screen.getByText(/#181/)).toBeInTheDocument();
  });

  test('loads older logs automatically when the log window scrolls to the top', async () => {
    render(<App />);

    const logWindow = screen.getByTestId('log-window');
    Object.defineProperty(logWindow, 'scrollHeight', {
      configurable: true,
      value: 2400
    });
    Object.defineProperty(logWindow, 'scrollTop', {
      configurable: true,
      value: 0,
      writable: true
    });

    fireEvent.scroll(logWindow);

    await waitFor(() => {
      expect(screen.getByTestId('log-window-summary')).toHaveTextContent('已加载 400 条');
    });
    expect(screen.getAllByTestId('log-row')).toHaveLength(400);
    expect(screen.getByText(/#181/)).toBeInTheDocument();
  });

  test('embeds configuration in the operations screen instead of a separate config page', () => {
    render(<App />);

    expect(screen.getByTestId('config-workbench')).toHaveAttribute('data-layout', 'side-pane');
    expect(screen.getByLabelText('配置状态')).toBeInTheDocument();
    expect(screen.getByLabelText('全局配置')).toBeInTheDocument();
    expect(screen.getByLabelText('生效对象')).toBeInTheDocument();
    expect(screen.queryByLabelText('路由统计')).not.toBeInTheDocument();
    expect(screen.queryByLabelText('关注会话筛选')).not.toBeInTheDocument();
  });

  test('edits key config fields from the side config pane', async () => {
    const user = userEvent.setup();
    render(<App />);

    expect(screen.getByTestId('config-workbench')).toHaveAttribute('data-layout', 'side-pane');
    expect(screen.getByLabelText('配置状态')).toBeInTheDocument();
    expect(screen.queryByText('身份识别')).not.toBeInTheDocument();
    expect(screen.getByText('工号')).toBeInTheDocument();
    expect(screen.queryByText('工号(带首字母)')).not.toBeInTheDocument();
    expect(screen.queryByText('关闭后，新消息会立即进入回复流程。')).not.toBeInTheDocument();
    expect(screen.queryByText('当前阈值')).not.toBeInTheDocument();
    expect(screen.getByLabelText('userAccount')).toHaveValue('E06231');
    const timingGroup = screen.getByRole('group', { name: '回复时机' });
    const immediateButton = within(timingGroup).getByRole('button', { name: '立即' });
    const awayButton = within(timingGroup).getByRole('button', { name: '离开后' });
    const awayMinutesInput = screen.getByLabelText('离开多久后开始自动回复');
    const persistLogsSwitch = screen.getByRole('switch', { name: '日志持久化' });
    expect(screen.queryByRole('switch', { name: '离开电脑后自动回复' })).not.toBeInTheDocument();
    expect(awayButton).toHaveAttribute('aria-pressed', 'true');
    expect(immediateButton).toHaveAttribute('aria-pressed', 'false');
    expect(awayMinutesInput).toBeEnabled();
    expect(persistLogsSwitch).toHaveAttribute('aria-checked', 'true');
    expect(screen.getByText('离开后')).toBeInTheDocument();
    await user.click(immediateButton);
    expect(immediateButton).toHaveAttribute('aria-pressed', 'true');
    expect(awayButton).toHaveAttribute('aria-pressed', 'false');
    expect(awayMinutesInput).toBeDisabled();
    await user.click(awayButton);
    expect(awayButton).toHaveAttribute('aria-pressed', 'true');
    expect(awayMinutesInput).toBeEnabled();
    await user.clear(awayMinutesInput);
    await user.type(awayMinutesInput, '8');
    const defaultSkillInput = screen.getByLabelText('默认使用的 skill');
    await user.clear(defaultSkillInput);
    await user.type(defaultSkillInput, '报价审批 skill');
    const replySuffixInput = screen.getByLabelText('回复后缀');
    await user.type(replySuffixInput, ' -- 数字生命');
    await user.click(persistLogsSwitch);

    expect(screen.getByText('未保存')).toBeInTheDocument();
    expect(awayMinutesInput).toHaveValue('8');
    expect(defaultSkillInput).toHaveValue('报价审批 skill');
    expect(replySuffixInput).toHaveValue(' -- 数字生命');
    expect(persistLogsSwitch).toHaveAttribute('aria-checked', 'false');
  });

  test('configures enabled conversations and the default fallback skill', async () => {
    const user = userEvent.setup();
    render(<App />);

    expect(screen.getByLabelText('默认使用的 skill')).toHaveValue('通用回复 skill');

    const scopeList = screen.getByTestId('effective-scope-list');
    expect(within(scopeList).getByText('产品推进群')).toBeInTheDocument();
    expect(within(scopeList).getByText('group:9283771')).toBeInTheDocument();
    expect(scopeList.querySelector('.type-icon')).not.toBeInTheDocument();
    expect(within(scopeList).queryByRole('checkbox')).not.toBeInTheDocument();
    expect(within(scopeList).getByRole('switch', { name: '产品推进群 自动回复' })).toHaveAttribute(
      'aria-checked',
      'true'
    );
    expect(within(scopeList).getByRole('switch', { name: '赵同学 自动回复' })).toHaveAttribute(
      'aria-checked',
      'false'
    );
    const customerGroupSkill = within(scopeList).getByLabelText('客户问题群 skill');
    expect(customerGroupSkill).toHaveAttribute('list', 'skill-options');
    expect(customerGroupSkill).toHaveAttribute('placeholder', '使用默认 skill');
    expect(customerGroupSkill).toHaveValue('');
    expect(within(scopeList).queryByText('实际使用')).not.toBeInTheDocument();
    expect(within(scopeList).queryByText('默认：通用回复 skill')).not.toBeInTheDocument();
    expect(within(scopeList).queryByText('自动回复')).not.toBeInTheDocument();
    expect(within(scopeList).queryByText('群聊 / 私聊')).not.toBeInTheDocument();
    expect(within(scopeList).queryByText('skill 路由')).not.toBeInTheDocument();
    expect(within(scopeList).queryByText('群聊')).not.toBeInTheDocument();
    expect(within(scopeList).queryByText('私聊')).not.toBeInTheDocument();
    expect(screen.queryByPlaceholderText('搜索 groupId、工号、skill')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '新增路由' })).not.toBeInTheDocument();

    await user.type(customerGroupSkill, '售后支持 skill');
    expect(customerGroupSkill).toHaveValue('售后支持 skill');

    await user.click(within(scopeList).getByRole('switch', { name: '赵同学 自动回复' }));

    expect(within(scopeList).getByRole('switch', { name: '赵同学 自动回复' })).toHaveAttribute(
      'aria-checked',
      'true'
    );
    expect(screen.getByText('未保存')).toBeInTheDocument();
  });
});
