// Everything the staff app reuses from the web app (../crowd-ops/src), in one place.
// These modules are plain JS + React hooks with no DOM access; metro.config.js swaps the
// web sync transport for src/sync.js.
export { IncidentsProvider, useIncidents } from '../../crowd-ops/src/incidents/IncidentsContext.jsx';
export { ChatProvider, useChat } from '../../crowd-ops/src/chat/ChatContext.jsx';
export { useUnread } from '../../crowd-ops/src/chat/useUnread.js';
export { isResolved } from '../../crowd-ops/src/incidents/incidentLogic.js';
export { typeLabel, priorityLabel, priorityClass, typeGlyph } from '../../crowd-ops/src/incidents/labels.js';
export { landmarkName, MAP_IMAGE } from '../../crowd-ops/src/data/venue.js';
export { clockAt } from '../../crowd-ops/src/lib/format.js';
export { COORDINATOR } from '../../crowd-ops/src/chat/mockChat.js';
export { senderName, unreadIn, visibleChannels } from '../../crowd-ops/src/chat/chatLogic.js';

export const MAP_DAY = require('../../crowd-ops/public/map/nibiru-day.webp');
export const MAP_NIGHT = require('../../crowd-ops/public/map/nibiru-night.webp');
