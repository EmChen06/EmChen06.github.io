-- Safe to run more than once.
CREATE TABLE IF NOT EXISTS ideas (
  id      INTEGER PRIMARY KEY AUTOINCREMENT,
  text    TEXT NOT NULL,
  name    TEXT NOT NULL DEFAULT '',
  status  TEXT NOT NULL DEFAULT 'new',   -- new, approved or hidden
  created INTEGER NOT NULL,              -- milliseconds
  visitor TEXT NOT NULL DEFAULT '',      -- random id from the visitor's browser
  ip      TEXT NOT NULL DEFAULT ''       -- scrambled address, wiped after a day
);
CREATE INDEX IF NOT EXISTS ideas_created ON ideas (created);

CREATE TABLE IF NOT EXISTS reactions (
  idea    INTEGER NOT NULL,
  emoji   INTEGER NOT NULL,              -- position in the page's EMO list
  visitor TEXT NOT NULL,
  ip      TEXT NOT NULL DEFAULT '',
  created INTEGER NOT NULL,
  PRIMARY KEY (idea, emoji, visitor)
);

CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
INSERT OR IGNORE INTO settings VALUES ('show', 'votes');   -- votes, or approved

-- Ohmie's starter ideas. Old dates, so visitors' ideas win ties.
INSERT OR IGNORE INTO ideas (id, text, name, status, created) VALUES
  (1, 'a friend. any friend', 'Ohmie', 'approved', 3),
  (2, 'an umbrella (i rust)', 'Ohmie', 'approved', 2),
  (3, 'a smaller robot to do my chores', 'Ohmie', 'approved', 1);
