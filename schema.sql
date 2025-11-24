-- Script de ejemplo para crear la tabla de reportes.
CREATE TABLE IF NOT EXISTS reportes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    fecha DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    latitud REAL NOT NULL,
    longitud REAL NOT NULL,
    altitud REAL DEFAULT 0,
    alarma INTEGER NOT NULL DEFAULT 0,
    nota TEXT DEFAULT ''
);

