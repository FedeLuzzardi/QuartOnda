import { advise } from './engine.js';
import { modelById } from './models.js';
onmessage = e => { const { id, p } = e.data; try { postMessage({ id, r: advise(p, modelById(p.model)) }); } catch (err) { postMessage({ id, err: String(err) }); } };
