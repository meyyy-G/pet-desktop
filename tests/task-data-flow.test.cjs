const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const source = fs.readFileSync(path.join(root, 'src/desktop_pet/web/scripts/pages/task.js'), 'utf8');
const html = fs.readFileSync(path.join(root, 'src/desktop_pet/web/index.html'), 'utf8');

test('Task UI uses only the Python bridge data source', () => {
  assert.doesNotMatch(source, /localStorage/);
  for (const method of ['getTasks', 'addTask', 'updateTask', 'setTaskCompleted', 'deleteTask']) {
    assert.match(source, new RegExp(`"${method}"`));
  }
  assert.match(source, /row\.classList\.add\(completed \? "is-marking-complete" : "is-marking-incomplete"\)/);
  assert.match(source, /setTimeout\(\(\) => bridgeCall\("setTaskCompleted"/);
  assert.match(source, /row\.classList\.add\("is-leaving"\)/);
});

test('Add Task opens a modal and no longer renders the old inline form', () => {
  for (const id of ['task-header-add', 'task-add-backdrop', 'task-add-form', 'task-add-name', 'task-add-date', 'task-add-duration', 'task-add-submit', 'task-add-cancel']) {
    assert.match(html, new RegExp(`id="${id}"`));
  }
  assert.doesNotMatch(html, /id="task-quick-add"|id="task-quick-title"/);
  assert.match(source, /function bindAddTaskDialog\(\)/);
  assert.match(source, /duration_minutes: Number\(duration\.value\)/);
});

test('Today and Upcoming reuse the standard task list without Day/Night groups', () => {
  assert.doesNotMatch(source, /tp-period-group|openPeriodMenu\(/);
  assert.match(source, /dom\.taskPageList\.replaceChildren\(\.\.\.\(tasks\.length \? tasks\.map\(task => taskRow\(task\)\)/);
  assert.match(source, /taskState\.view === "earlier" \? "Earlier" : taskState\.view === "upcoming" \? "upcoming" : taskState\.view === "completed" \? "clipboard-tick" : "day"/);
  assert.match(html, /src="\.\/assets\/task\/upcoming\.svg" alt="" \/>Upcoming/);
});

test('Earlier view shows incomplete tasks due before today', () => {
  assert.match(html, /data-task-view="today"[\s\S]*data-task-view="earlier"[\s\S]*data-task-view="upcoming"/);
  assert.match(source, /view === "earlier" \? open\.filter\(task => task\.date && task\.date < today\)/);
  assert.match(source, /"all", "today", "earlier", "upcoming", "completed"/);
});

test('All contains only unfinished Today and Upcoming tasks', () => {
  const filterSource = source.match(/function filteredTasks\(view = taskState\.view\) \{[\s\S]*?\n\}(?=\n\nfunction formatDuration)/)?.[0];
  assert.ok(filterSource, 'Task view filter is missing');
  const taskState = {
    view: 'all',
    filters: { categories: [], priorities: [], status: 'all' },
    tasks: [],
  };
  const toDateText = date => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  const today = new Date();
  const dateAt = offset => toDateText(new Date(today.getFullYear(), today.getMonth(), today.getDate() + offset));
  taskState.tasks = [
    { id: 'earlier', date: dateAt(-1), completed: false },
    { id: 'today', date: dateAt(0), completed: false },
    { id: 'upcoming', date: dateAt(1), completed: false },
    { id: 'completed', date: dateAt(0), completed: true },
  ];
  const filteredTasks = new Function('taskState', 'toDateText', `${filterSource}\nreturn filteredTasks;`)(taskState, toDateText);
  for (const [view, ids] of Object.entries({ all: ['today', 'upcoming'], today: ['today'], earlier: ['earlier'], upcoming: ['upcoming'], completed: ['completed'] })) {
    assert.deepEqual(filteredTasks(view).map(task => task.id), ids, `${view} classification`);
  }
  assert.match(source, /const current = tasks\.filter\(task => task\.date === today\)/);
  assert.match(source, /const upcoming = tasks\.filter\(task => task\.date > today\)/);
  assert.match(source, /const nextMidnight = new Date\(now\.getFullYear\(\), now\.getMonth\(\), now\.getDate\(\) \+ 1\)/);
  assert.match(source, /setTimeout\(\(\) => \{ renderAll\(\); refreshTasksAtMidnight\(\); \}/);
});

test('Task more menu supports editing, completion, moving, and deletion', () => {
  for (const label of ['Edit', 'Mark as completed', 'Move to', 'Delete']) {
    assert.match(source, new RegExp(`"${label}"`));
  }
  assert.match(source, /tp-menu-divider/);
  assert.match(source, /tp-menu-delete/);
  assert.match(source, /updateTask\(task\.id, \{ completed: !task\.completed \}\)/);
  assert.match(source, /createTaskDatePicker\(\(\) => task\.date, value => \{ closeMenu\(\); updateTask\(task\.id, \{ date: value \}\)/);
  assert.doesNotMatch(source, /dateInput\.type = "date"/);
});

test('Task form reuses the calendar and duration menu for add and edit', () => {
  assert.match(html, /id="task-add-date-trigger"/);
  assert.match(html, /id="task-add-duration-trigger"/);
  assert.match(html, /id="task-add-date" type="hidden"/);
  assert.match(html, /id="task-add-duration" type="hidden"/);
  assert.match(source, /calendar = createTaskDatePicker\(\(\) => date\.value/);
  assert.match(source, /openDurationMenu\(durationTrigger, Number\(duration\.value\)/);
  assert.match(source, /duration\.value = task \? String\(task\.duration_minutes\) : "45"/);
  assert.match(source, /if \(editingTask\) updateTask\(editingTask\.id, values, close, failed\)/);
});

test('Task sections collapse with the right arrow and keep view state', () => {
  assert.match(html, /data-task-section-toggle="primary"/);
  assert.match(html, /data-task-section-toggle="secondary"/);
  assert.match(source, /const collapsedTaskSections = \{ all: false, today: false, earlier: false, upcoming: false, completed: false, secondary: false \}/);
  assert.match(source, /collapsed \? "arrow-right4" : "arrow-down4"/);
  assert.match(source, /toggle\.setAttribute\("aria-expanded", String\(!collapsed\)\)/);
});

test('Task filter exposes tag, priority, and status controls', () => {
  assert.match(html, /id="task-filter-trigger"[^>]*aria-haspopup="dialog"/);
  assert.doesNotMatch(html, /id="task-filter-trigger"[^>]*disabled/);
  for (const value of ['work', 'design', 'personal', 'learning']) assert.match(html, new RegExp(`name="category" value="${value}"`));
  for (const value of ['low', 'medium', 'high']) assert.match(html, new RegExp(`name="priority" value="${value}"`));
  for (const value of ['all', 'incomplete', 'completed']) assert.match(html, new RegExp(`name="status" value="${value}"`));
  assert.match(source, /function bindTaskFilter\(\)/);
  assert.match(source, /categories\.includes\(task\.category\)/);
  assert.match(source, /priorities\.includes\(task\.priority\)/);
  assert.match(source, /task\.completed === \(status === "completed"\)/);
});

test('Task has no inline add form or Day/Night interface remnants', () => {
  const css = fs.readFileSync(path.join(root, 'src/desktop_pet/web/styles/pages/task.css'), 'utf8');
  assert.doesNotMatch(html, /id="task-quick-add"|id="task-date-select"|id="task-priority-select"/);
  assert.doesNotMatch(source, /quickPeriod|renderQuickPeriod|openDateMenu|openPriorityMenu|tp-period-group/);
  assert.doesNotMatch(css, /\.tp-quick-add|\.tp-period-group|\.tp-period-select|\.tp-calendar-menu/);
});

test('Sort supports chronological and priority order in the current Task view', () => {
  assert.match(html, /id="task-sort-trigger"[^>]*aria-haspopup="menu"/);
  assert.match(source, /function sortVisibleTasks\(a, b\)/);
  for (const mode of ['time-asc', 'time-desc', 'priority-high', 'priority-low']) {
    assert.ok(source.includes(`"${mode}"`), `${mode} is missing`);
  }
  assert.match(source, /filteredTasks\(\)\.sort\(sortVisibleTasks\)/);
  assert.match(source, /bindTaskSort\(\)/);
});

test('Home task tabs use All, Uncompleted, and Completed without Day/Night', () => {
  for (const view of ['all', 'uncompleted', 'completed']) {
    assert.match(html, new RegExp(`data-home-task-period="${view}"`));
  }
  assert.doesNotMatch(html, /data-home-task-period="day"|data-home-task-period="night"/);
  assert.match(source, /const completedTodayTasks = todayTasks\.filter\(task => task\.completed\)/);
});
