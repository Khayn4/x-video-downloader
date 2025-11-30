// page_script.js - Runs in MAIN world to access React internals

console.log("X Video Downloader: Page Script Loaded (v1.2)");

function init() {
    const observer = new MutationObserver((mutations) => {
        const videos = document.querySelectorAll('video');
        videos.forEach(video => {
            if (video.dataset.xDownloaderUrl) return; // Already processed
            processVideo(video);
        });
    });

    observer.observe(document.body, {
        childList: true,
        subtree: true
    });

    // Initial check
    document.querySelectorAll('video').forEach(processVideo);
}

function processVideo(video) {
    // 1. Try to find React Fiber
    const fiber = getReactFiber(video);
    if (!fiber) {
        return;
    }

    // 2. Traverse up to find video variants
    const variants = findVariants(fiber);
    if (variants && variants.length > 0) {
        const bestVariant = getBestVariant(variants);
        if (bestVariant) {
            console.log("X Video Downloader: Found MP4 URL via React", bestVariant.url);
            video.dataset.xDownloaderUrl = bestVariant.url;
        }
    }
}

function getReactFiber(dom) {
    let current = dom;
    // Search up to 5 levels
    for (let i = 0; i < 5; i++) {
        if (!current) break;
        const key = Object.keys(current).find(k => k.startsWith('__reactFiber'));
        if (key) {
            // console.log(`Found Fiber at level ${i} on`, current);
            return current[key];
        }
        current = current.parentElement;
    }
    return null;
}

function findVariants(fiber) {
    let current = fiber;
    let attempts = 0;
    while (current && attempts < 100) {
        const props = current.memoizedProps;
        if (props) {
            // Pattern 1: playerState
            if (props.playerState && props.playerState.tracks) {
                // Sometimes tracks contain the variants
            }

            // Pattern 2: mediaDefinition (Common)
            if (props.mediaDefinition) {
                if (props.mediaDefinition.video_info && props.mediaDefinition.video_info.variants) {
                    return props.mediaDefinition.video_info.variants;
                }
            }

            // Pattern 3: source (Common)
            if (props.source) {
                if (props.source.variants) {
                    return props.source.variants;
                }
            }

            // Pattern 4: Legacy tweet object
            if (props.tweet) {
                if (props.tweet.legacy && props.tweet.legacy.extended_entities) {
                    const media = props.tweet.legacy.extended_entities.media;
                    if (media && media.length > 0 && media[0].video_info) {
                        return media[0].video_info.variants;
                    }
                }
            }
        }
        current = current.return;
        attempts++;
    }
    return null;
}

function getBestVariant(variants) {
    let best = null;
    let maxBitrate = -1;

    variants.forEach(v => {
        // Content-type must be video/mp4
        if (v.content_type === 'video/mp4') {
            const bitrate = v.bitrate || 0;
            if (bitrate > maxBitrate) {
                maxBitrate = bitrate;
                best = v;
            }
        }
    });
    return best;
}

init();
