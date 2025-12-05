/**
 * Простая API-утилита для Gelbooru.
 * - searchPage(tag, pageIndex) => список миниатюр (thumbnails) с id и postUrl
 * - fetchFullImageUrl(postUrl) => реальная ссылка на файл (может быть gif / jpg / webm)
 *
 * Все запросы добавляют Cookie: "fringeBenefits=yup;"
 *
 * Замечания:
 * - tag должен быть в формате "tag1+tag2" (как попросил пользователь).
 * - pageIndex — нулевая страница (0 = первая страница)
 */

import { GelbooruThumb } from "../types";

const COOKIE = "fringeBenefits=yup;";
const BASE = "https://gelbooru.com";

export async function fetchWithCookie(url: string): Promise<string> {
    const res = await fetch(url, {
        headers: {
            Cookie: COOKIE,
            "User-Agent": "raycast-extension/gelbooru (fetch)"
        }
    });
    if (!res.ok) {
        throw new Error(`HTTP ${res.status} ${res.statusText}`);
    }
    return await res.text();
}

export async function searchPage(tag: string, pageIndex = 0): Promise<GelbooruThumb[]> {
    // xPages = 42 (как в C#)
    const xPages = 42;
    const pid = pageIndex * xPages;
    const url = `${BASE}/index.php?page=post&s=list&tags=${encodeURIComponent(tag)}&pid=${pid}`;
    const html = await fetchWithCookie(url);

    // Найдём все блоки <a id="p123"...><img src="THUMB"...>
    // Регексп похож на C#: <a id="p([0-9]+)" ...> <img ... src="...">
    const pattern = /<a[^>]*id="p([0-9]+)"[^>]*>([\s\S]*?)<\/a>/gmi;
    const imgPattern = /<img[^>]*src="([^"]+)"[^>]*>/mi;
    const thumbs: GelbooruThumb[] = [];
    let match;
    while ((match = pattern.exec(html)) !== null) {
        const id = match[1];
        const inner = match[2];
        const imgMatch = imgPattern.exec(inner);
        if (imgMatch) {
            // Обычно thumbnail может быть относительный или абсолютный
            let thumbUrl = imgMatch[1];
            if (thumbUrl.startsWith("//")) thumbUrl = "https:" + thumbUrl;
            if (thumbUrl.startsWith("/")) thumbUrl = BASE + thumbUrl;
            const postUrl = `${BASE}/index.php?page=post&s=view&id=${id}`;
            thumbs.push({ id, thumbUrl, postUrl });
        }
    }

    // Если не нашли через <a id="p...">, пробуем искать <span class="thumb"> или просто <img class="thumb">
    if (thumbs.length === 0) {
        const fallbackImgPattern = /<img[^>]*class="[^"]*thumb[^"]*"[^>]*src="([^"]+)"[^>]*data-md5="[^"]*"[^>]*>/gmi;
        let fm;
        while ((fm = fallbackImgPattern.exec(html)) !== null) {
            let thumbUrl = fm[1];
            if (thumbUrl.startsWith("//")) thumbUrl = "https:" + thumbUrl;
            if (thumbUrl.startsWith("/")) thumbUrl = BASE + thumbUrl;
            // ID unknown — leave empty, but postUrl can't be constructed -> туда не попадать
            thumbs.push({ id: "", thumbUrl, postUrl: "" });
        }
    }

    return thumbs;
}

export async function fetchFullImageUrl(postUrl: string): Promise<string | null> {
    if (!postUrl) return null;
    const html = await fetchWithCookie(postUrl);
    // В C# искали id="image" ... src="(...)"
    // Попробуем два варианта:
    // 1) <img id="image" ... src="...">
    const imgPattern = /id="image"[^>]*src="([^"]+)"/mi;
    const sourcePattern = /<source[^>]*src="([^"]+)"[^>]*type="video\/[^"]+"/mi;

    const imgMatch = imgPattern.exec(html);
    if (imgMatch && imgMatch[1]) {
        let link = imgMatch[1];
        if (link.startsWith("//")) link = "https:" + link;
        if (link.startsWith("/")) link = "https://gelbooru.com" + link;
        return link;
    }

    const sourceMatch = sourcePattern.exec(html);
    if (sourceMatch && sourceMatch[1]) {
        let link = sourceMatch[1];
        if (link.startsWith("//")) link = "https:" + link;
        if (link.startsWith("/")) link = "https://gelbooru.com" + link;
        return link;
    }

    // fallback: иногда на странице есть <a href="...">Download</a> или direct file links
    const downloadPattern = /<a[^>]*href="([^"]+)"[^>]*>\s*Download\s*<\/a>/mi;
    const dmatch = downloadPattern.exec(html);
    if (dmatch && dmatch[1]) {
        let link = dmatch[1];
        if (link.startsWith("//")) link = "https:" + link;
        if (link.startsWith("/")) link = "https://gelbooru.com" + link;
        return link;
    }

    return null;
}