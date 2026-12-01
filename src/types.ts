import type{Frame}from'./frame.ts';
export type Depth='glance'|'overview'|'detailed'|'close';
export interface Block{id:string;text:string;location:string;page?:number;note?:boolean}
export interface Chapter{id:string;title:string;blocks:Block[]}
export interface Book{id:string;title:string;author:string;format:string;category:'book'|'article'|'video'|'text';chapters:Chapter[];warnings:string[];addedAt:number;lastRead:number;chapterIndex:number;completed:string[];color:number;hash:string;demo?:boolean;url?:string;importVersion?:number;published?:{id:string;slug:string;visibility:'public'|'unlisted';at:number}}
export interface Settings{uiLanguage?:'fa'|'en';depth:Depth;purpose:'understand'|'learn'|'academic'|'apply';language:string;review:'off'|'internal';fontSize:number;theme:'paper'|'white'|'sepia'|'night';engine?:'offline'|'elevenlabs'}
export interface SavedPassage{id:string;bookId:string;chapterId:string;blockId:string;title:string;chapterTitle:string;text:string;location:string;savedAt:number}
export interface Usage{input:number;output:number}
export interface SummaryParagraph{heading?:string;text:string;evidence_ids:string[];pages?:number[];image?:{path:string;alt:string};table?:string[][];quote?:boolean}
export interface Summary{paragraphs:SummaryParagraph[];review:SummaryParagraph[];processed_blocks:number;total_blocks:number;language:string;mode:'ai';checked:boolean;model?:string;usage?:Usage}
export interface Overview{paragraphs:SummaryParagraph[];takeaways:SummaryParagraph[];checked:boolean;language:string;model:string;usage?:Usage}
export interface SummarySection{id:string;title:string;paragraphs:SummaryParagraph[]}
export interface GuideSection{kind:string;title:string;items:SummaryParagraph[]}
export interface Guide{type:string;type_label:string;sections:GuideSection[];model:string;usage?:Usage}
export interface BookReport{model:string;language:string;createdAt:number;updatedAt:number;parts:Record<string,Summary>;chapters:Record<string,Summary>;overview?:Overview;guide?:Guide}
export interface SummaryImage{path:string;type:string;data:ArrayBuffer}
// A summary written elsewhere, split into chapters: titles, overview and every chapter in one language and style.
export interface ImportedVersion{id:string;language:string;type:string;label:string;createdAt:number;bookTitle:string;titles:Record<string,string>;report:BookReport;images?:SummaryImage[]}
export interface ImportedSummary{markdown:string;sourcePath:string;images:SummaryImage[]}
export interface ImportedSummaries{latestLanguage:string;versions:Record<string,ImportedSummary>}
export interface Rating{source:string;rating:number;count:number|null;url:string|null}
export interface GoogleBookEdition{id:string;title:string;subtitle:string;authors:string[];publisher:string;published_date:string;language:string;pages:number|null;isbns:string[];url:string;preview_url:string|null;cover:string|null}
export interface BookInfo{title:string;authors:string[];year:string;publisher?:string;pages:number|null;categories:string[];description:string;ratings:Rating[];readers:number|null;wikipedia:{title:string;extract:string;url:string;license:string}|null;covers:string[];links:{name:string;url:string}[];google_edition?:GoogleBookEdition|null}
export interface KeyInfo{hint:string;model:string;price_in:number|null;price_out:number|null}
export type Role='owner'|'editor'|'reader';
export interface EditorRequest{status:'pending'|'approved'|'rejected';message:string;created:number}
export interface Account{user:{name:string;email:string};role:Role;editorRequest:EditorRequest|null;key:KeyInfo|null;voice:{hint:string;option:string}|null}
export interface Person{id:string;name:string;email:string;message?:string;created?:number}
export interface People{pending:Person[];editors:Person[]}
// A published book carries summaries, never the original text or file.
export interface PubPara{heading?:string;text:string;pages?:number[];chapters?:string[];quote?:boolean;table?:string[][];image?:{name:string;alt:string}}
export interface PubVersion{language:string;type:string;label:string;model?:string;createdAt?:number;overview?:{paragraphs:PubPara[];takeaways?:PubPara[]};guide?:{type_label:string;sections:{kind:string;title:string;items:PubPara[]}[]};chapters:Record<string,{paragraphs:PubPara[];review?:PubPara[]}>}
export interface PubChapter{id:string;title:Record<string,string>;group:'main'|'front'|'back'}
export interface Review{verdict:string;audience?:string;aboutAuthor?:string;authorImage?:{url:string;page:string}|null;ratings?:{value:number;source:string;count:number|null;url:string|null}[];critics?:{publication:string;reviewer:string;date:string;headline:string;stance:''|'positive'|'mixed'|'negative';excerpt:string;summary:string;url:string|null;translation?:string;headlineTranslation?:string;via?:string;verified?:boolean|null}[];searched?:{source:string;found:number;enabled:boolean}[];readers?:{name:string;stars:number|null;excerpt:string;summary:string;url:string|null;translation?:string}[];awards?:string[];impact?:string;themes?:string[];similar?:{title:string;author:string;why:string}[];rating:{value:number;source:string;count:number|null;url:string|null}|null;pros:string[];cons:string[];quotes:{text:string;who:string;source:string;url:string|null}[];sources:{name:string;url:string}[];model:string;createdAt:number}
export interface LocalReview{review:Review;approved:boolean}
export interface PubDoc{review?:Review|null;title:Record<string,string>;author:string;originalLanguage:string;chapters:PubChapter[];versions:PubVersion[];info?:Partial<BookInfo>|null;categories?:string[];authorNames?:Record<string,string>}
export interface PubBook{id:string;slug:string;title:string;titles:Record<string,string>;author:string;visibility:'public'|'unlisted';cover:string|null;updated:number;languages:string[];types:string[];chapters:number;rev?:string;audio?:string[];tags?:string[];categories?:string[];authorNames?:Record<string,string>;blurb?:string;slide?:{mode:'none'|'cover'|'art'|'upload';fit?:'fill'|'whole';caption?:string;captionUrl?:string;art?:string;credit?:{title:string;artist:string;year:string;page:string};frame?:Frame;framePhone?:Frame};rating?:{source:string;rating:number;count:number|null}|null;year?:string;doc?:PubDoc}
export interface VoiceSettings{voice?:string;model?:string;speed?:number;stability?:number;similarity?:number;style?:number;speakerBoost?:boolean;delivery?:string}
// A pronunciation fix: the word as the summary writes it, and how to write it so the voice reads it right. The server adds how often
// the word appears (count) and longer words that start with it (forms), which need fixes of their own.
export interface Fix{word:string;say:string}
export interface FixReport extends Fix{count:number;forms:{text:string;count:number}[]}
// A voice from Google's library for one language (fa-ir-techagent-1), with Google's own description.
export interface GoogleVoice{id:string;name:string;gender:string;pitch:string;description:string}
export interface NarrationStatus{status:'none'|'running'|'ready'|'failed';done:number;total:number;error?:string;engine?:'offline'|'elevenlabs'|'google_batch'|'mixed';runEngine?:'offline'|'elevenlabs'|'google_batch';batchState?:'uploading'|'submitted';type?:string;settings?:VoiceSettings;updated?:number;staleChapters?:string[];tracks:{title:string;chapterId:string|null;url:string;seconds?:number|null;engine?:string}[]}
export interface NarrationItem{key:string;title:string;chars:number;narrated:boolean;stale:boolean}
export interface NarrationEstimate{chars:number;seconds:number;items:NarrationItem[]}
export interface ElevenVoice{id:string;name:string;category:string;preview:string}
export interface AppConfig{google_client_id:string;signup:boolean;email?:boolean}
export interface ArtResult{file:string;title:string;artist:string;year:string;page:string;thumb:string;width:number;height:number}
export interface RelatedBook{title:string;author:string;year:string;cover:string|null;url:string|null;rating:number|null;why:string;source:string;count?:number|null;slug?:string|null;reason?:'author'|'pick'|'subject';subject?:string;localTitle?:string;localAuthor?:string;titles?:Record<string,string>}
export interface HomeConfig{seconds:number;slides:{id:string;hidden:boolean;seconds:number|null}[];shelf:boolean;stars:boolean;autoplay:boolean;title:string;text:string}
// ---- book requests and the update mailing list
export interface BookRequest{id:number;title:string;author:string;note:string;email:string;status:'new'|'planned'|'done'|'declined';bookId:string|null;told:boolean;created:number;same:number}
export interface MailingOverview{active:number;pending:number;left:number;auto:boolean;people:{email:string;status:string;source:string;created:number}[];sent:{bookId:string;sent:number;count:number}[]}
