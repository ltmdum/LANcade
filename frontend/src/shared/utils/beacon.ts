/**
 * Ask the beacon to show the LANcade app's QR code on its screen. Its captive portal answers on
 * port 80 of the address this page came from. The code can take a while to appear: the beacon
 * spaces it out between join codes.
 * @param hostname The page's hostname (the beacon's address).
 * @returns Whether the beacon took the request.
 */
export async function askBeaconForAppCode(hostname: string): Promise<boolean> {
  try {
    const res = await fetch(`http://${hostname}/app`, { method: 'POST' });
    return res.ok;
  } catch {
    return false;
  }
}
