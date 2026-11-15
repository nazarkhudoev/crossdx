type Level = "debug" | "info" | "warn" | "error";

type Fields = Record<string, unknown>;

function write(level: Level, message: string, fields: Fields = {}) {
  const line = JSON.stringify({
    level,
    time: new Date().toISOString(),
    message,
    ...fields,
  });
  if (level === "error") console.error(line);
  else if (level === "warn") console.warn(line);
  else console.log(line);
}

/** Structured JSON logger. Pass a request ID with `child` to trace one request. */
export function createLogger(base: Fields = {}) {
  return {
    debug: (message: string, fields?: Fields) => write("debug", message, { ...base, ...fields }),
    info: (message: string, fields?: Fields) => write("info", message, { ...base, ...fields }),
    warn: (message: string, fields?: Fields) => write("warn", message, { ...base, ...fields }),
    error: (message: string, fields?: Fields) => write("error", message, { ...base, ...fields }),
    child: (fields: Fields) => createLogger({ ...base, ...fields }),
  };
}

export const logger = createLogger();
export type Logger = ReturnType<typeof createLogger>;
