/** Sections on the articles page, in order. Rename one by changing its `name`. */
export const articleSections = [
    { id: "tech", name: "TECH" },
    { id: "content", name: "CONTENT CREATION" },
] as const;

export type Article = {
    slug: string;
    cmd: string;
    /** Which section of the articles page it's listed in. */
    section: (typeof articleSections)[number]["id"];
    title: string;
    summary: string;
    /** ISO date, e.g. "2026-11-18". */
    date: string;
    readingTime: string;
    cover: { src: string; alt: string };
    tags: string[];
};

export const articles: Article[] = [

    {
        slug: "writing-logos-backends-in-blood",
        cmd: "logos-blood-sdk",
        section: "tech",
        title: "Writing Logos Backends in Blood",
        summary:
            "How I built an SDK for writing Logos app backends in Blood: 12 C functions, a code generator, and the problems with memory, locks and crashes.",
        date: "2027-01-02",
        readingTime: "7 min read",
        cover: {
            src: "/articles/writing-logos-backends-in-blood.png",
            alt: "Two night skylines joined by a bridge with twelve lit cables, under a dark red moon",
        },
        tags: ["logos", "blood", "sdk", "ffi"],
    },
    {
        slug: "tar-guide",
        cmd: "tar-guide",
        section: "content",
        title: "The TAR Guide: Try, Analyze, Retry",
        summary:
            "A simple loop for making each short video better than the last: find the second people leave, fix that part, and post again.",
        date: "2026-12-27",
        readingTime: "10 min read",
        cover: {
            src: "/articles/tar-guide.png",
            alt: "A city skyline at night whose buildings get shorter from left to right, like a chart of people leaving a video",
        },
        tags: ["video", "reels", "shorts", "preperfect"],
    },
    {
        slug: "what-you-see-isnt-what-you-sign",
        cmd: "safe-signing",
        section: "tech",
        title: "What You See Isn't What You Sign",
        summary:
            "Why the biggest crypto thefts broke the screen, not the code, and what it takes to make signing safe.",
        date: "2026-11-19",
        readingTime: "8 min read",
        cover: {
            src: "/articles/what-you-see-isnt-what-you-sign.png",
            alt: "A transfer on screen next to the contract upgrade actually signed, under the title: what you see isn't what you sign",
        },
        tags: ["security", "signing", "ethereum", "logos"],
    },
    {
        slug: "your-wallet-has-already-told-someone",
        cmd: "rpc-privacy",
        section: "tech",
        title: "Your Wallet Has Already Told Someone",
        summary:
            "How hosted RPC providers see your balances, link your wallets and watch your trades, and what's being done about it.",
        date: "2026-11-18",
        readingTime: "8 min read",
        cover: {
            src: "/articles/article1.png",
            alt: "Logged wallet requests behind the title: your wallet has already told someone",
        },
        tags: ["privacy", "rpc", "ethereum", "logos"],
    },
];

export function getArticle(slug: string): Article | undefined {
    return articles.find((a) => a.slug === slug);
}

export function formatDate(iso: string): string {
    return new Date(iso).toLocaleDateString("en-GB", {
        day: "numeric",
        month: "long",
        year: "numeric",
        timeZone: "UTC",
    });
}
