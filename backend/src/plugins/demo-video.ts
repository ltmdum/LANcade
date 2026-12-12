import { LOCAL_DOCS_PATH } from '@lancade/shared';

/** Where the docs folder, and so each game's demo video, is published. */
const VIDEOS = 'https://ltmdum.github.io/LANcade/videos';

/**
 * The address of a game's demo video, published from `docs/videos`.
 * @param name The video's file name, without `.mp4`.
 * @returns The video's address.
 */
export function demoVideo(name: string): string {
  return `${VIDEOS}/${name}.mp4`;
}

/**
 * The same video from the server's own copy, for captive-portal mode, where phones can't reach
 * the LANcade website.
 * @param url A video's address, as {@link demoVideo} gives it.
 * @returns The address of the server's copy, or the address unchanged for any other video.
 */
export function localDemoVideo(url: string): string {
  return url.startsWith(`${VIDEOS}/`) ? `${LOCAL_DOCS_PATH}/videos/${url.slice(VIDEOS.length + 1)}` : url;
}
