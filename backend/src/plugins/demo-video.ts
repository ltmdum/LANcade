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
