# Vistula Task Manager Extended

An extended Task Manager for the **Team Project – IT** course (Advanced Task Manager & Team Collaboration).
Plain HTML, CSS and JavaScript hosted on GitHub Pages. Data is stored in Supabase (PostgreSQL)
and read and written through the Supabase REST API with `fetch()`.

- **Student ID:** 73196
- **Live application:** https://vistula-team-project-73196.github.io/vistula-task-manager-extended/
- **Statistics page:** https://vistula-team-project-73196.github.io/vistula-task-manager-extended/statistics.html
- **Application info:** https://vistula-team-project-73196.github.io/vistula-task-manager-extended/info.json

## Features

- Display, create, edit and delete tasks, mark them as completed or incomplete
- Display categories and create new ones
- Assign a category to a task and change it later
- Show the category name next to each task
- Filter tasks by category and by completion status (both filters work together)
- Statistics page with a Refresh Statistics button

## Database structure

Two tables, created by `database.sql`.

`categories`

- `id` – BIGINT, primary key, generated automatically
- `name` – TEXT, required

`tasks`

- `id` – BIGINT, primary key, generated automatically
- `title` – TEXT, required
- `description` – TEXT, optional
- `completed` – BOOLEAN, default `false`
- `category_id` – BIGINT, foreign key referencing `categories.id`

## Relationship between tasks and categories

It is a **one-to-many** relationship: one category can contain many tasks, and each task
belongs to one category. The relationship is stored in the foreign key
`tasks.category_id → categories.id`. The database does not accept a `category_id`
that does not exist in `categories`. Because of this foreign key the REST API can
return a task together with its category: `select=*,categories(name)`.

Row Level Security is enabled on both tables. The policies allow the public `anon` role to
read and insert categories and to read, insert, update and delete tasks, because this is a
demonstration database with test data only. No secret keys are stored in this repository.

## Example REST API requests

Base URL: `https://ikatrvyaaglkmefcqsqc.supabase.co/rest/v1`. Every request sends the public publishable key in the `apikey` header.

```bash
URL="https://ikatrvyaaglkmefcqsqc.supabase.co/rest/v1"
KEY="sb_publishable_Sqk_BqPar2yFKANVPB66Gw_8CsYpBqt"

# Retrieve all categories
curl "$URL/categories?select=*" -H "apikey: $KEY"

# Create a category
curl -X POST "$URL/categories" -H "apikey: $KEY" \
  -H "Content-Type: application/json" -d '{"name":"Hobby"}'

# Retrieve tasks together with category names
curl "$URL/tasks?select=*,categories(name)" -H "apikey: $KEY"

# Retrieve tasks from a selected category
curl "$URL/tasks?category_id=eq.1" -H "apikey: $KEY"

# Retrieve incomplete tasks
curl "$URL/tasks?completed=eq.false" -H "apikey: $KEY"

# Update a task, including its category
curl -X PATCH "$URL/tasks?id=eq.1" -H "apikey: $KEY" \
  -H "Content-Type: application/json" -d '{"completed":true,"category_id":1}'
```

The application combines the filters in one request, for example incomplete tasks of
category 1: `GET /tasks?select=*,categories(name)&category_id=eq.1&completed=eq.false`.

## Project files

- `index.html` – the Task Manager page
- `app.js` – application logic and REST calls
- `style.css` – styling
- `config.json` – public Supabase configuration (`supabaseUrl`, `supabasePublishableKey`, `tableName`, `categoriesTableName`)
- `info.json` – application information
- `statistics.html` – statistics page, added by my partner through a Pull Request
- `database.sql` – SQL that creates both tables, the foreign key, the RLS policies and test data
- `.github/workflows/supabase-keepalive.yml` – a daily read that keeps the free Supabase project from being paused

## Running locally

`config.json` is loaded with `fetch()`, and browsers block that for pages opened as `file://`.
Serve the folder over HTTP instead, for example `python -m http.server 8000`.
