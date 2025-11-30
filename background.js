const MENU_ID = "download-x-video";

function createContextMenu() {
  chrome.contextMenus.create({
    id: MENU_ID,
    title: "動画をダウンロード (X Video Downloader)",
    contexts: ["all"]
  }, () => {
    if (chrome.runtime.lastError) {
      // Menu might already exist, which is fine
      console.log("Context menu creation:", chrome.runtime.lastError.message);
    }
  });
}

chrome.runtime.onInstalled.addListener(createContextMenu);
chrome.runtime.onStartup.addListener(createContextMenu);

chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (info.menuItemId === MENU_ID) {
    // Ask content script for the URL of the video that was right-clicked
    chrome.tabs.sendMessage(tab.id, { type: "GET_CLICKED_VIDEO_URL" }, (response) => {
      if (chrome.runtime.lastError) {
        console.warn("Could not communicate with content script:", chrome.runtime.lastError);
        return;
      }

      if (response && response.url) {
        const filename = response.filename || `x_video_${Date.now()}.mp4`;
        downloadVideo(response.url, filename);
      } else {
        console.log("No video URL found for context menu click.");
        // Optional: Notify user via alert in content script?
      }
    });
  }
});

chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.type === "DOWNLOAD") {
    downloadVideo(request.url, request.filename);
    sendResponse({ success: true });
    return true; // Keep channel open
  }
});

function downloadVideo(url, filename) {
  chrome.downloads.download({
    url: url,
    filename: filename,
    saveAs: false
  }, (downloadId) => {
    if (chrome.runtime.lastError) {
      console.error("Download failed:", chrome.runtime.lastError);
    } else {
      console.log("Download started:", downloadId);
    }
  });
}
