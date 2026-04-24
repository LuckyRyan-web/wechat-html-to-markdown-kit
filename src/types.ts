import type TurndownService from 'turndown';

export type ConvertMode = 'clean' | 'readable' | 'faithful';

export interface ImageOptions {
    preferDataSrc?: boolean;
    altFallback?: string;
}

export interface ConvertOptions {
    selector?: string;
    sourceUrl?: string;
    frontmatter?: boolean;
    frontmatterData?: Record<string, unknown>;
    mode?: ConvertMode;
    headingHeuristic?: boolean;
    keepAlignment?: boolean;
    convertHighlights?: boolean;
    convertFakeLists?: boolean;
    removeWechatFooter?: boolean;
    image?: ImageOptions;
    turndown?: TurndownService.Options;
}

export interface ConvertResult {
    markdown: string;
    normalizedHtml: string;
    meta: Record<string, unknown>;
    warnings: string[];
}

export interface ResolvedConvertOptions {
    selector: string | undefined;
    sourceUrl: string | undefined;
    frontmatter: boolean;
    frontmatterData: Record<string, unknown>;
    mode: ConvertMode;
    headingHeuristic: boolean;
    keepAlignment: boolean;
    convertHighlights: boolean;
    convertFakeLists: boolean;
    removeWechatFooter: boolean;
    image: Required<ImageOptions>;
    turndown: TurndownService.Options;
}
