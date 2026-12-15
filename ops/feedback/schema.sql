-- Residents' reports. No names, emails or IP addresses: who sent a report is kept only as a salted hash,
-- to stop one person reporting the same suburb and topic twice and to cap reports per day.
CREATE TABLE IF NOT EXISTS reports (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  at TEXT NOT NULL,
  suburb TEXT NOT NULL,
  topic TEXT NOT NULL,
  answers TEXT NOT NULL,          -- JSON of the fixed choices
  years TEXT NOT NULL,
  note TEXT NOT NULL DEFAULT '',
  note_state TEXT NOT NULL DEFAULT 'none', -- none | pending | shown | hidden
  who TEXT NOT NULL               -- sha-256(SALT + ip)
);
CREATE INDEX IF NOT EXISTS reports_place ON reports (suburb, topic, at);
CREATE INDEX IF NOT EXISTS reports_who ON reports (who, at);
CREATE INDEX IF NOT EXISTS reports_review ON reports (note_state);
