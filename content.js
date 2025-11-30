// 既に実行済みなら何もしない
if (window.hasRunXDownloader) {
    // console.log("X Video Downloader already running");
} else {
    window.hasRunXDownloader = true;
    init();
}

function init() {
    console.log("X Video Downloader: Initialized (Action Bar Mode) v1.4");

    const observer = new MutationObserver((mutations) => {
        checkForVideos();
    });

    observer.observe(document.body, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ['data-x-downloader-url']
    });

    // 初回実行
    checkForVideos();
}

function checkForVideos() {
    const videos = document.querySelectorAll('video');

    videos.forEach((video, index) => {
        const tweetArticle = video.closest('article[data-testid="tweet"]');
        if (!tweetArticle) {
            return;
        }

        // Check if button already exists in this tweet
        if (tweetArticle.dataset.xDownloaderAdded) {
            return;
        }

        let videoUrl = null;

        // 1. Check if page_script found the URL (React Fiber)
        if (video.dataset.xDownloaderUrl) {
            videoUrl = video.dataset.xDownloaderUrl;
            console.log(`Video ${index}: Found URL via React`, videoUrl);
        } else {
            // 2. Fallback to DOM search
            videoUrl = findBestSource(video);
            if (videoUrl) console.log(`Video ${index}: Found URL via DOM`, videoUrl);
        }

        if (videoUrl) {
            addDownloadButtonToActionBar(tweetArticle, video, videoUrl);
        }
    });
}

function findBestSource(video) {
    let bestSource = null;
    let bestBitrate = 0;

    // sourceタグから探す
    const sources = video.querySelectorAll('source');
    if (sources.length > 0) {
        sources.forEach(source => {
            const url = source.src;
            if (url && (url.includes('.mp4') || url.includes('video.twimg.com'))) {
                const bitrate = extractBitrate(url);
                if (bitrate > bestBitrate) {
                    bestBitrate = bitrate;
                    bestSource = url;
                }
            }
        });
    }

    // video.src自体もチェック
    if (video.src) {
        if (video.src.includes('.mp4') || video.src.includes('video.twimg.com')) {
            const bitrate = extractBitrate(video.src);
            if (bitrate > bestBitrate) {
                bestSource = video.src;
            }
        }
    }

    return bestSource;
}

function extractBitrate(url) {
    const match = url.match(/tag=(\d+)/);
    if (match) {
        return parseInt(match[1], 10);
    }
    return 1;
}

function getTweetInfo(article) {
    try {
        if (!article) return { username: 'unknown', tweetId: Date.now() };

        const timeLink = article.querySelector('a[href*="/status/"]');
        if (timeLink) {
            const href = timeLink.getAttribute('href');
            const parts = href.split('/');
            const statusIndex = parts.indexOf('status');
            if (statusIndex > 0) {
                const username = parts[statusIndex - 1];
                const tweetId = parts[statusIndex + 1];
                return { username, tweetId };
            }
        }
    } catch (e) {
        console.error("Error extracting tweet info:", e);
    }
    return { username: 'x_video', tweetId: Date.now() };
}

function addDownloadButtonToActionBar(article, video, url) {
    // Find the action bar.
    // Strategy 1: Look for the group containing the reply button
    let actionBar = null;
    const replyBtn = article.querySelector('[data-testid="reply"]');
    if (replyBtn) {
        actionBar = replyBtn.closest('div[role="group"]');
    }

    // Strategy 2: Look for the group containing the like button
    if (!actionBar) {
        const likeBtn = article.querySelector('[data-testid="like"]');
        if (likeBtn) {
            actionBar = likeBtn.closest('div[role="group"]');
        }
    }

    // Strategy 3: Generic role="group" (usually the last one in the article)
    if (!actionBar) {
        const groups = article.querySelectorAll('div[role="group"]');
        if (groups.length > 0) {
            actionBar = groups[groups.length - 1];
        }
    }

    if (!actionBar) {
        console.warn("X Video Downloader: Action bar not found for article", article);
        return;
    }

    console.log("X Video Downloader: Injecting button into action bar", actionBar);

    const button = document.createElement('div');
    button.className = 'x-video-downloader-action-btn';
    button.title = '動画をダウンロード';
    button.setAttribute('role', 'button');
    button.setAttribute('tabindex', '0');

    // Download Icon (SVG)
    button.innerHTML = `
<svg viewBox="0 0 24 24" aria-hidden="true">
    <g>
        <path d="M12 15.586l-4.293-4.293-1.414 1.414L12 18.414l5.707-5.707-1.414-1.414L12 15.586z"></path>
        <path d="M13 3h-2v12h2V3z"></path>
        <path d="M21 19v2H3v-2h18z"></path>
    </g>
</svg>
    `;

    button.onclick = (e) => {
        e.stopPropagation();
        e.preventDefault();

        if (button.classList.contains('downloading')) return;

        button.classList.add('downloading');

        const { username, tweetId } = getTweetInfo(article);
        const filename = `${username}_${tweetId}.mp4`;

        chrome.runtime.sendMessage({
            type: "DOWNLOAD",
            url: url,
            filename: filename
        }, (response) => {
            if (chrome.runtime.lastError) {
                console.warn("X Video Downloader: Connection lost", chrome.runtime.lastError);
                alert("拡張機能が更新されました。ページをリロードしてください。");
                button.classList.remove('downloading');
                return;
            }

            // Reset after delay
            setTimeout(() => {
                button.classList.remove('downloading');
            }, 3000);
        });
    };

    // Append to the action bar
    actionBar.appendChild(button);
    article.dataset.xDownloaderAdded = "true";
}

// --- Context Menu Support ---
let lastRightClickedVideoData = null;

document.addEventListener('contextmenu', (e) => {
    // Try to find the video element related to the click
    // 1. Direct click on video
    let video = e.target.closest('video');

    // 2. Click on an overlay (common in X) -> search down
    if (!video) {
        video = e.target.querySelector('video');
    }

    // 3. Click on a sibling or nearby element (common in DMs)
    if (!video) {
        // Try to find a video in the same container (e.g., message entry)
        const container = e.target.closest('[data-testid="messageEntry"]') || e.target.closest('article');
        if (container) {
            video = container.querySelector('video');
        }
    }

    if (video && video.dataset.xDownloaderUrl) {
        // Prevent X from hijacking the context menu (especially in DMs)
        e.stopPropagation();
        e.stopImmediatePropagation();

        // Determine filename
        let filename = `x_video_${Date.now()}.mp4`;

        // Try to get tweet info if it's a tweet
        const tweetArticle = video.closest('article[data-testid="tweet"]');
        if (tweetArticle) {
            const { username, tweetId } = getTweetInfo(tweetArticle);
            filename = `${username}_${tweetId}.mp4`;
        } else {
            // DM or other context
            const messageEntry = video.closest('[data-testid="messageEntry"]');
            if (messageEntry) {
                filename = `dm_video_${Date.now()}.mp4`;
            }
        }

        lastRightClickedVideoData = {
            url: video.dataset.xDownloaderUrl,
            filename: filename
        };
        console.log("X Video Downloader: Context menu target found", lastRightClickedVideoData);
    } else {
        lastRightClickedVideoData = null;
    }
}, true); // Capture phase

chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    if (request.type === "GET_CLICKED_VIDEO_URL") {
        sendResponse(lastRightClickedVideoData || {});
    }
});
