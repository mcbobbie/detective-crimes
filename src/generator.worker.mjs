import { generate } from './engine.mjs';
self.onmessage = (event) => {
  const { seed, options } = event.data;
  try {
    const { puzzle } = generate(seed, options);
    self.postMessage({ puzzle });
  } catch (error) {
    self.postMessage({
      error:
        error instanceof Error
          ? error.message
          : 'The case could not be generated.',
    });
  }
};
