import { config } from 'zod/v4';

// Imported before the SDK: App sets this in its constructor, after zod has probed `Function` and the host's CSP reported it.
config({ jitless: true });
