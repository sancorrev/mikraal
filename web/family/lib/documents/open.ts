import { documentsApi } from "./client";

/**
 * Opens one file in a new tab. Opening is recorded on the server, so it only happens when the person presses, once, and
 * nothing is kept. The tab is opened at once, empty: a browser blocks one that opens after waiting for the server.
 * Returns the address when the browser did not let the tab open, to offer it as a link.
 */
export async function openFile(fileId: string): Promise<string | undefined> {
  const tab = window.open("", "_blank");
  // The file never gets a hold of the app's page.
  if (tab) tab.opener = null;
  try {
    const { url } = await documentsApi.link(fileId);
    if (!tab || tab.closed) return url;
    tab.location.replace(url);
    return undefined;
  } catch (e) {
    tab?.close();
    throw e;
  }
}
