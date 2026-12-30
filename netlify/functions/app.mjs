import { handle } from '../../server/handler.mjs';
export default (req, context) => handle(req, context);
export const config = { path: '/*', preferStatic: true };
