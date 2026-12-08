/*
 * File:     app.js
 * Purpose:  Task Manager logic. Loads the public Supabase configuration from
 *           config.json and works with the "tasks" and "categories" tables
 *           through the Supabase (PostgREST) REST API with fetch().
 * Author:   Vistula student 73196
 * Created:  2026-10-31
 * Modified: 2026-12-08
 */

'use strict';

const REQUIRED_CONFIG_FIELDS = ['supabaseUrl', 'supabasePublishableKey', 'tableName', 'categoriesTableName'];

const state = {
  config: null,     // values from config.json
  tasks: [],        // tasks currently shown (already filtered by the database)
  categories: [],   // all categories
  editingId: null,  // id of the task in the form; null means "create" mode
};

const ui = {
  form: document.getElementById('task-form'),
  title: document.getElementById('task-title'),
  description: document.getElementById('task-description'),
  category: document.getElementById('task-category'),
  submit: document.getElementById('task-submit'),
  cancel: document.getElementById('task-cancel'),
  categoryForm: document.getElementById('category-form'),
  categoryName: document.getElementById('category-name'),
  filterCategory: document.getElementById('filter-category'),
  filterStatus: document.getElementById('filter-status'),
  list: document.getElementById('task-list'),
  status: document.getElementById('status-message'),
};

/* ---------- status message ---------- */

function showStatus(text, kind = 'info') {
  ui.status.textContent = text;
  ui.status.className = kind; // info | success | error
}

/* ---------- configuration ---------- */

async function loadConfig() {
  const response = await fetch('config.json', { cache: 'no-store' });
  if (!response.ok) {
    throw new Error(`config.json could not be loaded (HTTP ${response.status})`);
  }
  const config = await response.json();

  for (const field of REQUIRED_CONFIG_FIELDS) {
    if (typeof config[field] !== 'string' || config[field].trim() === '') {
      throw new Error(`config.json has no "${field}" value`);
    }
  }
  return config;
}

/* ---------- REST API ---------- */

// Sends one request to a table of the Supabase REST API.
// Example: request('GET', 'tasks', '?completed=eq.false')
// The publishable key goes only into the "apikey" header.
async function request(method, table, query, body) {
  const url = `${state.config.supabaseUrl}/rest/v1/${table}${query}`;
  const headers = { apikey: state.config.supabasePublishableKey };
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  // Ask the API to return the changed rows, so we can see that something changed.
  if (method !== 'GET') headers.Prefer = 'return=representation';

  const response = await fetch(url, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });

  const text = await response.text();
  const data = text ? JSON.parse(text) : null;

  if (!response.ok) {
    const reason = data && data.message ? data.message : response.statusText;
    throw new Error(`HTTP ${response.status}: ${reason}`);
  }
  return data;
}

// GET /categories?select=*
function getCategories() {
  return request('GET', state.config.categoriesTableName, '?select=*&order=id.asc');
}

// POST /categories
function createCategory(name) {
  return request('POST', state.config.categoriesTableName, '', { name });
}

// GET /tasks?select=*,categories(name)
// plus &category_id=eq.{id} and &completed=eq.true|false when a filter is chosen.
// "categories(name)" follows the foreign key and adds the category name to each task.
function getTasks() {
  let query = '?select=*,categories(name)&order=id.asc';
  if (ui.filterCategory.value !== '') {
    query += `&category_id=eq.${ui.filterCategory.value}`;
  }
  if (ui.filterStatus.value !== '') {
    query += `&completed=eq.${ui.filterStatus.value}`;
  }
  return request('GET', state.config.tableName, query);
}

// POST /tasks
function createTask(task) {
  return request('POST', state.config.tableName, '', task);
}

// PATCH /tasks?id=eq.{id} changes only the columns that are in the body.
async function updateTask(id, changes) {
  const rows = await request('PATCH', state.config.tableName, `?id=eq.${id}`, changes);
  if (rows.length === 0) {
    throw new Error(`task #${id} was not found`);
  }
}

// DELETE /tasks?id=eq.{id}
async function removeTask(id) {
  const rows = await request('DELETE', state.config.tableName, `?id=eq.${id}`);
  if (rows.length === 0) {
    throw new Error(`task #${id} was not found`);
  }
}

/* ---------- rendering ---------- */

// Fills one <select> with the categories. firstLabel is the option with an
// empty value ("No category" in the form, "All" in the filter).
function fillCategorySelect(select, firstLabel) {
  const selected = select.value;
  select.replaceChildren(new Option(firstLabel, ''));
  for (const category of state.categories) {
    select.append(new Option(category.name, String(category.id)));
  }
  select.value = selected; // keep what the user had chosen
  if (select.selectedIndex === -1) select.value = '';
}

function renderCategories() {
  fillCategorySelect(ui.category, 'No category');
  fillCategorySelect(ui.filterCategory, 'All');
}

function makeButton(className, label) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = className;
  button.textContent = label;
  return button;
}

// Text goes in through textContent only: the tables are publicly
// writable, so their content must never be interpreted as HTML.
function renderTask(task) {
  const item = document.createElement('li');
  item.className = 'task-item';
  item.dataset.id = String(task.id);
  item.dataset.completed = String(task.completed);

  const title = document.createElement('h3');
  title.className = 'task-title';
  title.textContent = task.title;

  const description = document.createElement('p');
  description.className = 'task-description';
  description.textContent = task.description ?? '';

  // task.categories is the related row from the categories table (or null).
  const category = document.createElement('span');
  category.className = 'task-category';
  category.textContent = task.categories ? task.categories.name : 'No category';

  const status = document.createElement('span');
  status.className = 'task-status';
  status.textContent = task.completed ? 'Completed' : 'Incomplete';

  const actions = document.createElement('div');
  actions.className = 'task-actions';
  actions.append(
    makeButton('toggle-task', task.completed ? 'Mark as incomplete' : 'Mark as completed'),
    makeButton('edit-task', 'Edit'),
    makeButton('delete-task', 'Delete'),
  );

  item.append(title, description, category, status, actions);
  return item;
}

async function loadCategories() {
  state.categories = await getCategories();
  renderCategories();
}

async function loadTasks() {
  state.tasks = await getTasks();
  ui.list.replaceChildren(...state.tasks.map(renderTask));
}

/* ---------- actions ---------- */

// Runs one database operation, reloads the task list and reports the outcome.
async function perform(action, operation, successMessage) {
  try {
    await operation();
    await loadTasks();
    showStatus(successMessage, 'success');
  } catch (error) {
    showStatus(`Could not ${action}: ${error.message}`, 'error');
  }
}

// task = null switches the form to "create" mode, a task switches it to "edit".
function setFormMode(task) {
  state.editingId = task ? task.id : null;
  ui.title.value = task ? task.title : '';
  ui.description.value = task ? (task.description ?? '') : '';
  ui.category.value = task && task.category_id !== null ? String(task.category_id) : '';
  ui.submit.textContent = task ? 'Save changes' : 'Add task';
  ui.cancel.hidden = !task;
  ui.form.classList.toggle('editing', Boolean(task));
}

function startEdit(id) {
  const task = state.tasks.find((t) => t.id === id);
  setFormMode(task);
  ui.title.focus();
  showStatus(`Editing task #${id}.`, 'info');
}

function toggleTask(id) {
  const task = state.tasks.find((t) => t.id === id);
  const completed = !task.completed;
  return perform(
    'update the task status',
    () => updateTask(id, { completed }),
    `Task #${id} marked as ${completed ? 'completed' : 'incomplete'}.`,
  );
}

function deleteTask(id) {
  return perform('delete the task', async () => {
    await removeTask(id);
    if (state.editingId === id) setFormMode(null);
  }, `Task #${id} deleted.`);
}

/* ---------- events ---------- */

ui.form.addEventListener('submit', async (event) => {
  event.preventDefault();

  const title = ui.title.value.trim();
  if (!title) {
    showStatus('Title is required.', 'error');
    return;
  }
  const fields = {
    title,
    description: ui.description.value.trim() || null,
    category_id: ui.category.value === '' ? null : Number(ui.category.value),
  };

  ui.submit.disabled = true;
  if (state.editingId === null) {
    await perform('add the task', async () => {
      await createTask(fields);
      setFormMode(null);
    }, `Task "${title}" added.`);
  } else {
    const id = state.editingId;
    const task = state.tasks.find((t) => t.id === id);
    // Send only the fields that really changed.
    const changes = {};
    for (const name of Object.keys(fields)) {
      if (fields[name] !== task[name]) changes[name] = fields[name];
    }
    if (Object.keys(changes).length === 0) {
      setFormMode(null);
      showStatus('Nothing was changed.', 'info');
    } else {
      await perform('save the task', async () => {
        await updateTask(id, changes);
        setFormMode(null);
      }, `Task #${id} saved.`);
    }
  }
  ui.submit.disabled = false;
});

ui.cancel.addEventListener('click', () => {
  setFormMode(null);
  showStatus('Editing cancelled.', 'info');
});

ui.categoryForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  const name = ui.categoryName.value.trim();
  if (!name) return;

  try {
    await createCategory(name);
    await loadCategories();
    ui.categoryName.value = '';
    showStatus(`Category "${name}" added.`, 'success');
  } catch (error) {
    showStatus(`Could not add the category: ${error.message}`, 'error');
  }
});

// A changed filter sends a new request; the database does the filtering.
async function applyFilters() {
  try {
    await loadTasks();
    showStatus(`Showing ${state.tasks.length} task(s).`, 'info');
  } catch (error) {
    showStatus(`Could not load tasks: ${error.message}`, 'error');
  }
}

ui.filterCategory.addEventListener('change', applyFilters);
ui.filterStatus.addEventListener('change', applyFilters);

ui.list.addEventListener('click', async (event) => {
  const button = event.target.closest('button');
  if (!button) return;

  const id = Number(button.closest('.task-item').dataset.id);
  if (button.classList.contains('edit-task')) {
    startEdit(id);
    return;
  }

  // Disabled while the request runs, so a double click does not send it twice.
  button.disabled = true;
  if (button.classList.contains('toggle-task')) await toggleTask(id);
  else if (button.classList.contains('delete-task')) await deleteTask(id);
  button.disabled = false;
});

/* ---------- start ---------- */

async function init() {
  showStatus('Loading tasks...', 'info');
  try {
    state.config = await loadConfig();
    await loadCategories();
    await loadTasks();
    showStatus(`Loaded ${state.tasks.length} task(s) from the database.`, 'success');
  } catch (error) {
    showStatus(`Could not start: ${error.message}`, 'error');
  }
}

init();
