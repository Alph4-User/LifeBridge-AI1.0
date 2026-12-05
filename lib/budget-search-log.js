'use strict';

const {database}=require('./accounts');

function store(){
  const db=database();
  db.exec(`
    CREATE TABLE IF NOT EXISTS budget_search_logs (
      id INTEGER PRIMARY KEY,
      summary TEXT NOT NULL
    );
    CREATE TRIGGER IF NOT EXISTS trim_budget_search_logs
    AFTER INSERT ON budget_search_logs
    BEGIN
      DELETE FROM budget_search_logs WHERE id IN (
        SELECT id FROM budget_search_logs ORDER BY id DESC LIMIT -1 OFFSET 100
      );
    END;
  `);
  return db;
}

function append(summary){
  store().prepare('INSERT INTO budget_search_logs (summary) VALUES (?)').run(JSON.stringify(summary));
}

function recent(){
  return store().prepare('SELECT summary FROM budget_search_logs ORDER BY id DESC LIMIT 100')
    .all().map(row=>JSON.parse(row.summary));
}

module.exports={append,recent};
