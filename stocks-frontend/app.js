const REFRESH_INTERVAL = 5000;
const MAX_VISIBLE_FAILURES = 100;

const elements = {
  runButton: document.querySelector('#run-button'),
  runLabel: document.querySelector('#run-label'),
  errorsButton: document.querySelector('#errors-button'),
  updateErrorsSection: document.querySelector('#update-errors-section'),
  updateErrorsTotal: document.querySelector('#update-errors-total'),
  emptyUpdateErrors: document.querySelector('#empty-update-errors'),
  updateErrorsTableWrap: document.querySelector('#update-errors-table-wrap'),
  updateErrorRows: document.querySelector('#update-error-rows'),
  statusIcon: document.querySelector('#status-icon'),
  statusTitle: document.querySelector('#status-title'),
  statusBadge: document.querySelector('#status-badge'),
  statusDescription: document.querySelector('#status-description'),
  lastRun: document.querySelector('#last-run'),
  updatedCount: document.querySelector('#updated-count'),
  failedCount: document.querySelector('#failed-count'),
  errorPanel: document.querySelector('#error-panel'),
  runError: document.querySelector('#run-error'),
  failureTotal: document.querySelector('#failure-total'),
  emptyFailures: document.querySelector('#empty-failures'),
  failureTableWrap: document.querySelector('#failure-table-wrap'),
  failureRows: document.querySelector('#failure-rows'),
  failureOverflow: document.querySelector('#failure-overflow'),
  connectionState: document.querySelector('#connection-state'),
};

const states = {
  idle: { title: 'Ожидает запуска', badge: 'Ожидание', icon: '—' },
  running: { title: 'Обновление остатков', badge: 'Выполняется', icon: '↻' },
  success: { title: 'Синхронизация завершена', badge: 'Успешно', icon: '✓' },
  partial: { title: 'Есть необновлённые позиции', badge: 'Частично', icon: '!' },
  error: { title: 'Не удалось выполнить проход', badge: 'Ошибка', icon: '!' },
};

function formatDate(value) {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat('ru-RU', {
    dateStyle: 'medium',
    timeStyle: 'medium',
  }).format(date);
}

function formatCount(value) {
  return new Intl.NumberFormat('ru-RU').format(Number(value) || 0);
}

function createCell(value, className) {
  const cell = document.createElement('td');
  if (className) cell.className = className;
  cell.textContent = value === undefined || value === null || value === ''
    ? '—'
    : String(value);
  return cell;
}

function renderFailures(items) {
  const failures = Array.isArray(items) ? items : [];
  const visibleFailures = failures.slice(0, MAX_VISIBLE_FAILURES);

  elements.failureTotal.textContent =
    `${formatCount(failures.length)} ${pluralize(failures.length, 'позиция', 'позиции', 'позиций')}`;
  elements.emptyFailures.hidden = failures.length > 0;
  elements.failureTableWrap.hidden = failures.length === 0;
  elements.failureOverflow.hidden = failures.length <= MAX_VISIBLE_FAILURES;
  elements.failureOverflow.textContent = failures.length > MAX_VISIBLE_FAILURES
    ? `Показаны первые ${MAX_VISIBLE_FAILURES} из ${formatCount(failures.length)} позиций.`
    : '';
  elements.failureRows.replaceChildren();

  for (const failure of visibleFailures) {
    const row = document.createElement('tr');
    row.append(
      createCell(failure.sku),
      createCell(failure.chrtId),
      createCell(failure.amount, 'amount-cell'),
      createCell(failure.reason, 'reason-cell'),
    );
    elements.failureRows.append(row);
  }
}

function pluralize(number, one, few, many) {
  const mod100 = number % 100;
  if (mod100 >= 11 && mod100 <= 14) return many;
  switch (number % 10) {
    case 1: return one;
    case 2:
    case 3:
    case 4: return few;
    default: return many;
  }
}

function renderStatus(status) {
  const state = states[status.state] || states.idle;
  const isRunning = status.state === 'running';

  elements.statusTitle.textContent = state.title;
  elements.statusBadge.textContent = state.badge;
  elements.statusBadge.className = `badge ${status.state || 'idle'}`;
  elements.statusIcon.textContent = state.icon;
  elements.statusIcon.className = `status-icon ${status.state || 'idle'}`;
  elements.statusDescription.textContent = isRunning
    ? `Проход начат ${formatDate(status.startedAt)}`
    : status.state === 'success'
      ? 'Все найденные позиции успешно переданы в Wildberries.'
      : status.state === 'partial'
        ? 'Часть позиций не обновилась. Подробности указаны ниже.'
        : status.state === 'error'
          ? 'Проверьте подключение и настройки сервиса.'
          : 'Ожидается следующий автоматический проход.';
  elements.lastRun.textContent = formatDate(status.lastRun);
  elements.updatedCount.textContent = formatCount(status.updatedCount);
  elements.failedCount.textContent = formatCount(status.failedCount);
  elements.runButton.disabled = isRunning;
  elements.runLabel.textContent = isRunning ? 'Проверка выполняется' : 'Запустить проверку';
  elements.errorPanel.hidden = !status.error;
  elements.runError.textContent = status.error || '';
  elements.connectionState.textContent = 'Сервис подключён';
  elements.connectionState.className = 'connected';
  renderFailures(status.failedItems);
}

async function loadStatus() {
  try {
    const response = await fetch('/api/stocks/status', { cache: 'no-store' });
    if (!response.ok) {
      throw new Error(`Сервис ответил с кодом ${response.status}`);
    }
    renderStatus(await response.json());
  } catch (error) {
    elements.connectionState.textContent = error.message || 'Не удалось подключиться к сервису';
    elements.connectionState.className = 'disconnected';
    elements.statusTitle.textContent = 'Нет связи с сервисом';
    elements.statusBadge.textContent = 'Нет подключения';
    elements.statusBadge.className = 'badge error';
    elements.statusIcon.textContent = '!';
    elements.statusIcon.className = 'status-icon error';
    elements.statusDescription.textContent = 'Проверьте, что backend запущен.';
    elements.runButton.disabled = false;
    elements.runLabel.textContent = 'Запустить проверку';
  }
}

function renderUpdateErrors(errors) {
  const items = Array.isArray(errors) ? errors : [];
  elements.updateErrorsTotal.textContent =
    `${formatCount(items.length)} ${pluralize(items.length, 'ошибка', 'ошибки', 'ошибок')}`;
  elements.emptyUpdateErrors.hidden = items.length > 0;
  elements.updateErrorsTableWrap.hidden = items.length === 0;
  elements.updateErrorRows.replaceChildren();

  for (const error of items) {
    const row = document.createElement('tr');
    const barcodes = Array.isArray(error.barcodes) ? error.barcodes : [];
    row.append(
      createCell(formatDate(error.createdAt)),
      createCell(error.code ?? '—'),
      createCell(error.errorText, 'reason-cell'),
      createCell(barcodes.join(', ') || '—'),
    );
    elements.updateErrorRows.append(row);
  }
}

async function loadUpdateErrors() {
  elements.updateErrorsSection.hidden = false;
  elements.errorsButton.disabled = true;

  try {
    const response = await fetch('/api/stocks/errors', { cache: 'no-store' });
    if (!response.ok) {
      throw new Error(`Не удалось загрузить ошибки (код ${response.status})`);
    }
    renderUpdateErrors(await response.json());
  } catch (error) {
    elements.updateErrorsSection.hidden = false;
    elements.updateErrorsTotal.textContent = 'Ошибка загрузки';
    elements.emptyUpdateErrors.hidden = false;
    elements.emptyUpdateErrors.querySelector('strong').textContent = 'Не удалось загрузить журнал';
    elements.emptyUpdateErrors.querySelector('p').textContent =
      error.message || 'Проверьте подключение к сервису.';
  } finally {
    elements.errorsButton.disabled = false;
  }
}

async function startRun() {
  elements.runButton.disabled = true;
  elements.runLabel.textContent = 'Запуск…';

  try {
    const response = await fetch('/api/stocks/run', { method: 'POST' });
    if (response.status === 409) {
      await loadStatus();
      return;
    }
    if (!response.ok) {
      throw new Error(`Не удалось запустить проход (код ${response.status})`);
    }
    renderStatus(await response.json());
  } catch (error) {
    elements.connectionState.textContent = error.message || 'Не удалось запустить проверку';
    elements.connectionState.className = 'disconnected';
    elements.runButton.disabled = false;
    elements.runLabel.textContent = 'Повторить запуск';
  }
}

elements.runButton.addEventListener('click', startRun);
elements.errorsButton.addEventListener('click', loadUpdateErrors);
loadStatus();
window.setInterval(loadStatus, REFRESH_INTERVAL);
