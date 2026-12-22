import constants from '../constants.json' with { type: 'json' };

/**
 * Where a server on an offline host serves its own copy of the guides (`/docs/games`) and the
 * demo videos (`/docs/videos`), for phones that can't reach the LANcade website.
 */
export const LOCAL_DOCS_PATH = constants.LOCAL_DOCS_PATH;
