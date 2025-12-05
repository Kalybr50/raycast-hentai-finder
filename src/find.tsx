import { Action, ActionPanel, Grid, Icon, showToast, Toast, open, Clipboard, useNavigation, Detail } from "@raycast/api";
import { useState, useEffect } from "react";
import { searchPage, fetchFullImageUrl, fetchWithCookie } from "./api/gelbooru";

export default function Command() {
    const { push } = useNavigation();
    const [query, setQuery] = useState("");
    const [thumbs, setThumbs] = useState<any[]>([]);
    const [isLoading, setIsLoading] = useState(false);

    async function getMaxPages(tag: string): Promise<number> {
        try {
            const html = await fetchWithCookie(`https://gelbooru.com/index.php?page=post&s=list&tags=${tag}`);
            const lastPageMatch = html.match(/pid=([0-9]+)" alt="last page"/);

            if (lastPageMatch) {
                const xPages = 42;
                return Math.min(Math.floor(parseInt(lastPageMatch[1], 10) / xPages) + 1, 476);
            }

            return 1; // если не нашли, возвращаем 1
        } catch (err) {
            console.error(err);
            return 1;
        }
    }

    // Debounce search
    useEffect(() => {
        const trimmed = query.trim();
        if (!trimmed) {
            setThumbs([]);
            return;
        }

        const timer = setTimeout(() => {
            runSearch(trimmed);
        }, 500); // подождать 0.5 сек после ввода

        return () => clearTimeout(timer);
    }, [query]);

    async function runSearch(tagInput: string) {
        const tag = tagInput.trim();
        if (!tag) return;

        setIsLoading(true);
        setThumbs([]);

        try {
            // Получаем максимальное количество страниц для этого тега
            const maxPages = await getMaxPages(tag);
            // Выбираем случайную страницу
            const randomPage = maxPages > 0 ? Math.floor(Math.random() * maxPages) : 0;

            // Получаем результаты с этой страницы
            const results = await searchPage(tag, randomPage);
            setThumbs(results);

            if (results.length === 0) {
                await showToast({ style: Toast.Style.Failure, title: "No results" });
            } else {
                await showToast({ style: Toast.Style.Success, title: `Found ${results.length} images. Pages ${maxPages}` });
            }
        } catch (err: any) {
            await showToast({ style: Toast.Style.Failure, title: "Search error", message: String(err?.message ?? err) });
        } finally {
            setIsLoading(false);
        }
    }

    return (
        <Grid
            inset={Grid.Inset.Medium}
            searchText={query}
            onSearchTextChange={setQuery}
            searchBarPlaceholder="Enter tag (tag1 tag2)"
            isLoading={isLoading}
        >
            {thumbs.length > 0 ? (
                thumbs.map((t) => (
                    <Grid.Item
                        key={t.id || t.thumbUrl}
                        content={t.thumbUrl}
                        title={t.id ? `#${t.id}` : ""}
                        actions={
                            <ActionPanel>
                                <Action
                                    title="Open Detail"
                                    icon={Icon.Eye}
                                    onAction={async () => {
                                        const full = await fetchFullImageUrl(t.postUrl);
                                        if (!full) {
                                            await showToast({ style: Toast.Style.Failure, title: "Full image not found" });
                                            return;
                                        }

                                        push(
                                            <Detail
                                                navigationTitle={t.id ? `#${t.id}` : ""}
                                                markdown={`![image](${full})`}
                                                actions={
                                                    <ActionPanel>
                                                        <Action title="Open in Browser" icon={Icon.Globe} onAction={() => open(full)} />
                                                        <Action
                                                            title="Copy Image Link"
                                                            icon={Icon.Clipboard}
                                                            onAction={async () => {
                                                                await Clipboard.copy(full);
                                                                await showToast({ style: Toast.Style.Success, title: "Copied" });
                                                            }}
                                                        />
                                                        <Action title="Open Post Page" icon={Icon.Document} onAction={() => open(t.postUrl)} />
                                                    </ActionPanel>
                                                }
                                            />
                                        );
                                    }}
                                />
                                <Action title="Open in Browser" icon={Icon.Globe} onAction={async () => {
                                    const full = await fetchFullImageUrl(t.postUrl);
                                    if (!full) {
                                        await showToast({ style: Toast.Style.Failure, title: "Full image not found" });
                                        return;
                                    }
                                    open(full);
                                    await showToast({ style: Toast.Style.Success, title: "Image opened in Browser" });
                                }} />
                                <Action
                                    title="Copy Image Link"
                                    icon={Icon.Clipboard}
                                    shortcut={{ modifiers: ["alt"], key: "enter" }}
                                    onAction={async () => {
                                        const full = await fetchFullImageUrl(t.postUrl);
                                        if (!full) {
                                            await showToast({ style: Toast.Style.Failure, title: "Full image not found" });
                                            return;
                                        }
                                        await Clipboard.copy(full);
                                        await showToast({ style: Toast.Style.Success, title: "Copied" });
                                    }}
                                />
                            </ActionPanel>
                        }
                    />
                ))
            ) : query.trim() === "" ? (
                <Grid.EmptyView
                    title="Start typing your tag!"
                    description="Enter any Gelbooru tag and images will appear automatically."
                    icon={Icon.MagnifyingGlass}
                />
            ) : (
                <Grid.EmptyView title="No results found" icon={Icon.XmarkCircle} />
            )}
        </Grid>
    );
}