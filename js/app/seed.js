/* A new workspace starts completely empty. Records are only ever created by the
   person using the app (or by importing from the simulated Lead Discovery). */
import { emptyDiscovery } from './discovery/types.js';

export const emptyData = () => ({
  leads: [], companies: [], opportunities: [], outreach: [], conversations: [], tasks: [],
  activity: [], notifications: [], templates: [], research: {}, discovery: emptyDiscovery(), counter: 1000
});
