const TAG = { info: 'INFO', success: 'OK  ', warn: 'WARN', error: 'ERR ' };

function emit(level, source, message) {
  if (process.env.NODE_ENV === 'test') return;
  console.log(`[${TAG[level] || level}] ${source}: ${message}`);
}

export const logger = {
  info: (source, msg) => emit('info', source, msg),
  success: (source, msg) => emit('success', source, msg),
  warn: (source, msg) => emit('warn', source, msg),
  error: (source, msg) => emit('error', source, msg),
};
