/**
 * @copyright 2010-2027 Blackcube - Philippe Gaultier
 * @license https://www.blackcube.io/license
 * @link https://www.blackcube.io
 */

import { mkdir, mkdtemp, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, relative } from 'node:path';
import { ConnectionProvider } from '@blackcube/active-record';
import { Dcore, Models } from '@blackcube/dcore';
import { CacheFile, FileProvider, FilesystemType } from '@blackcube/fileprovider';
import { TABLE_PREFIX } from './dcore-tables';
import { properties } from './elastic-helper';

/**
 * What the measure holds of the stored files of the site: the picture every file is, and their paths.
 */
export interface IMeasuredFiles {
    png: string;
    files: string[];
}

/**
 * The rows of the site the measures are read from.
 */
export interface ISeoSite {
    slugs: Record<string, Models.Slug>;
    contents: Record<string, Models.Content>;
    tags: Record<string, Models.Tag>;
    exampleHostId: number;
    sitemapXeo: Models.GlobalXeo;
}

/**
 * The folder of the stored files of a case, and what reads it.
 */
export interface ISeoFiles {
    root: string;
    fileProvider: FileProvider;
    cacheFile: CacheFile;
}

/**
 * Give the cases of a suite two local filesystems and a cache of files in a temporary folder, and give them to
 * dcore with the connection of the suite. Called after `useDcoreTables()`.
 */
export function useSeoFiles(): ISeoFiles {
    const files = {} as ISeoFiles;

    beforeEach(async () => {
        files.root = await mkdtemp(join(tmpdir(), 'node-ssr-seo-'));
        await mkdir(join(files.root, 'fs'));
        await mkdir(join(files.root, 'tmp'));
        await mkdir(join(files.root, 'cache'));
        files.fileProvider = new FileProvider({
            filesystems: {
                '@blfs': { type: FilesystemType.LOCAL, path: join(files.root, 'fs') },
                '@bltmp': { type: FilesystemType.LOCAL, path: join(files.root, 'tmp') },
            },
        });
        files.cacheFile = new CacheFile({ fileProvider: files.fileProvider, cachePath: join(files.root, 'cache'), cacheUrl: '/cache' });
        Dcore.configure({ connection: ConnectionProvider.get(), fileProvider: files.fileProvider, cacheFile: files.cacheFile });
    });

    afterEach(async () => {
        Dcore.clear();
        await rm(files.root, { recursive: true, force: true });
    });

    return files;
}

/**
 * The files of the cache of a case, sorted as the measure sorted them.
 */
export async function cachedFiles(files: ISeoFiles): Promise<string[]> {
    const cached: string[] = [];

    for (const entry of await readdir(join(files.root, 'cache'), { recursive: true, withFileTypes: true })) {
        if (entry.isFile() === true) {
            cached.push(relative(join(files.root, 'cache'), join(entry.parentPath, entry.name)));
        }
    }

    return cached.sort();
}

async function schemaId(name: string, kind: string): Promise<number> {
    const schema = await Models.ElasticSchema.query().andWhere({ name, kind }).one() as Models.ElasticSchema;

    return schema.getId() as number;
}

async function createSlug(path: string, hostId = 1, active = true): Promise<Models.Slug> {
    const slug = new Models.Slug();

    slug.setHostId(hostId);
    slug.setPath(path);
    slug.setActive(active);
    await slug.save();

    return slug;
}

async function createSitemap(slug: Models.Slug, priority = 0.5, frequency = 'daily', active = true): Promise<void> {
    const sitemap = new Models.Sitemap();

    sitemap.setSlugId(slug.getId() as number);
    sitemap.setPriority(priority);
    sitemap.setFrequency(frequency);
    sitemap.setActive(active);
    await sitemap.save();
}

async function createElement<TElement extends Models.Content | Models.Tag>(
    element: TElement,
    name: string,
    slug: Models.Slug | null,
    languageId: string | null,
    active = true,
    elasticSchemaId: number | null = null,
    values: Record<string, unknown> = {},
): Promise<TElement> {
    element.setName(name);
    element.setLanguageId(languageId);
    element.setSlugId(slug === null ? null : slug.getId());
    element.setActive(active);
    if (elasticSchemaId !== null) {
        properties(element).elasticSchemaId = elasticSchemaId;
        for (const [property, value] of Object.entries(values)) {
            properties(element)[property] = value;
        }
    }
    await element.save();

    return element;
}

async function createBloc(elasticSchemaId: number, values: Record<string, unknown>, active = true): Promise<Models.Bloc> {
    const bloc = new Models.Bloc();

    properties(bloc).elasticSchemaId = elasticSchemaId;
    bloc.setActive(active);
    for (const [property, value] of Object.entries(values)) {
        properties(bloc)[property] = value;
    }
    await bloc.save();

    return bloc;
}

async function createGlobalXeo(hostId: number, kind: string, name: string, active: boolean, elasticSchemaId: number, values: Record<string, unknown>): Promise<Models.GlobalXeo> {
    const globalXeo = new Models.GlobalXeo();

    globalXeo.setHostId(hostId);
    globalXeo.setKind(kind);
    globalXeo.setName(name);
    globalXeo.setActive(active);
    properties(globalXeo).elasticSchemaId = elasticSchemaId;
    for (const [property, value] of Object.entries(values)) {
        properties(globalXeo)[property] = value;
    }
    await globalXeo.save();

    return globalXeo;
}

async function createParameter(domain: string, name: string, value: string | null): Promise<void> {
    const parameter = new Models.Parameter();

    parameter.setDomain(domain);
    parameter.setName(name);
    parameter.setValue(value);
    await parameter.save();
}

async function createMenu(name: string, description: string | null, parent: Models.LlmMenu | null, content: Models.Content | null = null, tag: Models.Tag | null = null): Promise<Models.LlmMenu> {
    const menu = new Models.LlmMenu();

    menu.setName(name);
    menu.setDescription(description);
    menu.setContentId(content === null ? null : content.getId());
    menu.setTagId(tag === null ? null : tag.getId());
    if (parent === null) {
        await menu.save();
    } else {
        await menu.saveInto(parent);
    }

    return menu;
}

async function createXeo(slug: Models.Slug, active: boolean, fill: (xeo: Models.Xeo) => void): Promise<Models.Xeo> {
    const xeo = new Models.Xeo();

    xeo.setSlugId(slug.getId() as number);
    xeo.setActive(active);
    fill(xeo);
    await xeo.save();

    return xeo;
}

/**
 * Write the site of the measure, row after row as the PHP wrote it: the ids, and so the order of what is read, are
 * the ones of the measure.
 */
export async function buildSeoSite(files: ISeoFiles, measured: IMeasuredFiles): Promise<ISeoSite> {
    const png = Buffer.from(measured.png, 'base64');

    for (const file of measured.files) {
        await files.fileProvider.write(file, png);
    }

    const example = new Models.Host();

    example.setName('www.example.com');
    example.setActive(true);
    example.setSiteAlternateName('Example');
    example.setSiteDescription('An example site');
    await example.save();

    const exampleHostId = example.getId() as number;

    const slugs: Record<string, Models.Slug> = {
        home: await createSlug('/'),
        about: await createSlug('/a-propos'),
        aboutEn: await createSlug('about'),
        contact: await createSlug('/contact', exampleHostId),
        inactive: await createSlug('/inactive'),
        noSitemap: await createSlug('/no-sitemap'),
        sitemapOff: await createSlug('/sitemap-off'),
        slugOff: await createSlug('/slug-off', 1, false),
        plain: await createSlug('/plain?a=1&b=<2>"\''),
        news: await createSlug('/tags/news'),
        bare: await createSlug('/bare'),
    };

    await createSitemap(slugs.home, 0.8, 'daily');
    await createSitemap(slugs.about);
    await createSitemap(slugs.aboutEn, 0.0, 'monthly');
    await createSitemap(slugs.contact, 1.0, 'weekly');
    await createSitemap(slugs.inactive);
    await createSitemap(slugs.sitemapOff, 0.5, 'daily', false);
    await createSitemap(slugs.slugOff);
    await createSitemap(slugs.plain, 0.25, '');
    await createSitemap(slugs.news, 1.0, 'weekly');

    const hero = await schemaId('Hero', 'page');
    const contents: Record<string, Models.Content> = {};

    contents.about = await createElement(new Models.Content(), 'À propos', slugs.about, 'fr');
    contents.aboutEn = await createElement(new Models.Content(), 'About', slugs.aboutEn, 'en', true, hero, {
        title: 'About <em>us</em>',
        description: '<p>Who we are</p>',
    });
    contents.aboutDe = await createElement(new Models.Content(), 'Über uns', null, 'de');
    contents.home = await createElement(new Models.Content(), 'Accueil', slugs.home, 'fr', true, hero, {
        overline: 'Bienvenue',
        title: 'Un <em>CMS</em> &amp; plus',
        description: '<p>Texte <strong>riche</strong> &eacute;crit\nsur deux lignes</p><ul><li>un</li><li>deux</li></ul>',
        image: '@blfs/seo/hero.png',
        alt: 'Héro',
        label: 'En savoir plus',
        route: `dcore-c-${contents.about.getId()}`,
        secondaryLabel: 'Contact',
        secondaryUrl: 'https://example.org/contact',
    });
    contents.contact = await createElement(new Models.Content(), 'Contact', slugs.contact, 'en');
    contents.inactive = await createElement(new Models.Content(), 'Inactive', slugs.inactive, 'fr', false);
    contents.noSitemap = await createElement(new Models.Content(), 'No sitemap', slugs.noSitemap, 'fr');
    contents.sitemapOff = await createElement(new Models.Content(), 'Sitemap off', slugs.sitemapOff, 'fr');
    contents.slugOff = await createElement(new Models.Content(), 'Slug off', slugs.slugOff, 'fr');
    contents.plain = await createElement(new Models.Content(), 'Plain', slugs.plain, null);
    contents.bare = await createElement(new Models.Content(), 'Bare', slugs.bare, 'fr');
    await contents.about.linkTranslation(contents.aboutEn);
    await contents.about.linkTranslation(contents.aboutDe);

    const tags: Record<string, Models.Tag> = {
        news: await createElement(new Models.Tag(), 'News', slugs.news, 'fr', true, hero, { title: 'Les nouvelles', description: 'Sans balise' }),
        bare: await createElement(new Models.Tag(), 'Bare tag', null, null),
    };

    const section = await schemaId('Section', 'bloc');
    const contentSchema = await schemaId('Content', 'bloc');
    const image = await schemaId('Image', 'bloc');
    const cta = await schemaId('CTA', 'bloc');
    const stat = await schemaId('Stat', 'bloc');

    const homeBlocs = [
        await createBloc(section, { level: '2', title: 'Un titre\n  sur deux lignes', description: `<p>Un <a href="dcore-c-${contents.about.getId()}">lien interne</a>, un <a href="/chemin">chemin</a>, un <a href="https://example.org/x">lien externe</a>, une <a href="#ancre">ancre</a>, un <a href="mailto:a@example.org">courriel</a> et une <a href="dcore-t-${tags.news.getId()}">route de tag</a>.</p>` }),
        await createBloc(section, { level: '0', title: 'Sans niveau', description: '' }),
        await createBloc(section, { level: '3', title: '', description: '<p>Sans titre</p>' }),
        await createBloc(contentSchema, { position: 'left', description: '<p>Un paragraphe.</p><p>Un autre, avec <em>emphase</em>.</p>', image: '@blfs/seo/photo.png', alt: 'Une photo' }),
        await createBloc(contentSchema, { description: '<p>Sans image</p>', image: '', alt: '' }),
        await createBloc(image, { image: '@blfs/seo/missing.png', alt: 'Absente', description: 'Une image absente', label: 'Voir', url: 'https://example.org/voir' }),
        await createBloc(image, { image: '@blfs/seo/photo.png', alt: 'Présente', description: '', label: 'Lire', route: 'dcore-c-999999999', url: '/repli' }),
        await createBloc(cta, { level: '2', title: 'Agir', description: '<p>Maintenant</p>', label: 'Aller', route: '', url: '' }),
        await createBloc(cta, { level: '4', title: 'Écrire', label: 'Contact', url: '//cdn.example.org/contact' }),
        await createBloc(await schemaId('Code', 'bloc'), { language: 'php', filename: 'index.php', code: "<?php\n\necho '<b>bold</b>';\n" }),
        await createBloc(await schemaId('Error', 'bloc'), { description: '<p>Sans gabarit</p>' }),
        await createBloc(await schemaId('FAQ', 'bloc'), { title: 'Une question ?', description: '<p>Une réponse.</p>' }),
        await createBloc(stat, { title: '42', description: '<strong>pour cent</strong>' }),
        await createBloc(await schemaId('Feature', 'bloc'), { icon: '@blfs/seo/logo.png', alt: 'Logo', title: 'Rapide', description: 'Une ligne\n\n\n\nUne autre', url: 'guide/demarrer' }),
        await createBloc(await schemaId('Media', 'bloc'), { url: 'https://example.org/video.mp4', title: '', description: '' }),
        await createBloc(await schemaId('Callout', 'bloc'), { level: 'info', title: 'Note', description: '<p>Inactif</p>' }, false),
    ];

    for (const homeBloc of homeBlocs) {
        await contents.home.attachBloc(homeBloc);
    }
    await tags.news.attachBloc(await createBloc(stat, { title: '7', description: 'nouvelles' }));

    const authors: Models.Author[] = [];
    const authorRows: Array<[string, string, string | null, string | null, string | null, string | null, string | null, string | null]> = [
        ['Ada', 'Lovelace', 'Mathématicienne', 'Analytical Engines', 'Calcul\n\n  Programmes \n0', 'https://example.org/ada', '@blfs/seo/author.png', 'https://a.example/ada\nhttps://b.example/ada'],
        ['', '', 'Sans nom', null, null, null, null, null],
        ['Grace', '', null, null, null, null, '@blfs/seo/missing.png', '\n \n'],
    ];

    for (const [firstname, lastname, jobTitle, worksFor, knowsAbout, url, authorImage, sameAs] of authorRows) {
        const author = new Models.Author();

        author.setFirstname(firstname);
        author.setLastname(lastname);
        author.setJobTitle(jobTitle);
        author.setWorksFor(worksFor);
        author.setKnowsAbout(knowsAbout);
        author.setUrl(url);
        author.setImage(authorImage);
        author.setSameAs(sameAs);
        author.setActive(true);
        await author.save();
        authors.push(author);
    }
    await contents.home.attachAuthor(authors[0]);
    await contents.home.attachAuthor(authors[1]);
    await contents.aboutEn.attachAuthor(authors[0]);
    await contents.aboutEn.attachAuthor(authors[2]);

    const xeos: Record<string, Models.Xeo> = {
        home: await createXeo(slugs.home, true, (xeo) => {
            xeo.setTitle('Accueil <b>SEO</b>');
            xeo.setDescription('La description &amp; le reste');
            xeo.setImage('@blfs/seo/hero.png');
            xeo.setKeywords('cms\n\n php \n0\n');
            xeo.setNoindex(true);
            xeo.setOg(true);
            xeo.setTwitter(true);
            xeo.setTwitterCard('summary_large_image');
            xeo.setSpeakable(true);
            xeo.setCanonicalSlugId(slugs.about.getId());
            xeo.setJsonldType('Article');
        }),
        about: await createXeo(slugs.about, true, (xeo) => {
            xeo.setTitle('À propos');
            xeo.setOg(true);
            xeo.setOgType('article');
            xeo.setNofollow(true);
            xeo.setAccessibleForFree(false);
        }),
        aboutEn: await createXeo(slugs.aboutEn, true, (xeo) => {
            xeo.setTitle('0');
            xeo.setDescription('');
        }),
        contact: await createXeo(slugs.contact, true, (xeo) => {
            xeo.setTitle('Contact us');
            xeo.setImage('@blfs/seo/missing.png');
        }),
        noSitemap: await createXeo(slugs.noSitemap, false, (xeo) => {
            xeo.setTitle('Inactive xeo');
            xeo.setOg(true);
        }),
        news: await createXeo(slugs.news, true, (xeo) => {
            xeo.setTitle('  ');
            xeo.setTwitter(true);
        }),
    };

    const faq = await schemaId('FAQ', 'xeo');
    const xeoImage = await schemaId('Image', 'xeo');
    const video = await schemaId('Video', 'xeo');
    const xeoBlocs = [
        await createBloc(hero, { overline: 'Le surtitre', title: 'Le <em>titre</em> du héros', description: '<p>La description du héros</p>', image: '@blfs/seo/photo.png' }),
        await createBloc(hero, { title: 'Un second héros' }),
        await createBloc(faq, { name: 'Première <b>question</b> ?', acceptedAnswer: '<p>Première réponse.</p>' }),
        await createBloc(faq, { name: 'Question inactive', acceptedAnswer: 'x' }, false),
        await createBloc(faq, { name: '', acceptedAnswer: 'Sans question' }),
        await createBloc(faq, { name: 'Sans réponse', acceptedAnswer: '' }),
        await createBloc(xeoImage, { name: 'Une image', caption: 'Sa <i>légende</i>', contentUrl: '@blfs/seo/photo.png' }),
        await createBloc(xeoImage, { name: '', caption: '', contentUrl: '@blfs/seo/missing.png' }),
        await createBloc(video, { name: 'Une vidéo', description: '<p>Sa description</p>', contentUrl: 'https://example.org/video.mp4' }),
        await createBloc(video, { name: '', description: '', contentUrl: '' }),
        await createBloc(await schemaId('WebPage', 'xeo'), { name: 'Hors graphe' }),
    ];

    for (const xeoBloc of xeoBlocs) {
        await xeos.home.attachBloc(xeoBloc);
    }
    await xeos.aboutEn.attachBloc(await createBloc(faq, { name: '', acceptedAnswer: '' }));

    const organization = await schemaId('Organization', 'xeo');
    const webSite = await schemaId('WebSite', 'xeo');
    const rawData = await schemaId('RawData', 'xeo');

    await createGlobalXeo(1, 'Organization', 'Blackcube', true, organization, {
        organizationType: 'Corporation',
        logo: '@blfs/seo/logo.png',
        email: 'contact@example.org',
        telephone: '+33 1 00 00 00 00',
        streetAddress: '1 rue de la Paix',
        postalCode: '75002',
        addressLocality: 'Paris',
        addressRegion: '',
        addressCountry: 'FR',
        vatID: 'FR00000000000',
        iso6523Code: '0',
        sameAs: 'https://a.example\n\n https://b.example \n0\n',
        contactType: 'customer service',
        foundingDate: '2010',
        numberOfEmployees: '12',
    });
    await createGlobalXeo(exampleHostId, 'Organization', '', true, organization, { logo: '@blfs/seo/missing.png', sameAs: '\n' });
    await createGlobalXeo(1, 'WebSite', 'Le site', true, webSite, { inLanguage: 'fr-FR', hasSearchAction: true, searchTarget: 'https://example.org/search?q={search_term_string}' });
    await createGlobalXeo(exampleHostId, 'WebSite', 'Example', false, webSite, { inLanguage: 'en' });
    await createGlobalXeo(1, 'Robots', 'Robots', true, rawData, { rawData: 'User-agent: *\nDisallow: /admin\nSitemap: https://localhost/sitemap.xml' });
    await createGlobalXeo(exampleHostId, 'Robots', 'Robots', false, rawData, { rawData: 'User-agent: none' });

    const sitemapXeo = await createGlobalXeo(1, 'Sitemap', 'Sitemap', true, rawData, { rawData: '' });

    await createParameter('PROJECT', 'NAME', '  Le projet  ');
    await createParameter('PROJECT', 'NAME.EN', 'The project');
    await createParameter('PROJECT', 'SUMMARY', ' Un résumé\nsur deux lignes ');
    await createParameter('PROJECT', 'SUMMARY.EN', '   ');

    const rootFr = await createMenu('Racine', 'La racine', null, contents.home);
    const docs = await createMenu('Documentation', 'Les guides', rootFr);

    await createMenu('À propos', 'Qui nous sommes', docs, contents.about);
    await createMenu('  ', null, docs, null, tags.news);
    await createMenu('Sans lien', 'Un nœud sans élément', docs);
    await createMenu('Inactive', null, docs, contents.inactive);
    await createMenu('Slug off', null, docs, contents.slugOff);

    const plainSection = await createMenu('', '  ', rootFr, contents.plain);
    const deep = await createMenu('Bare', 'Bare', plainSection, contents.bare);

    await createMenu('Accueil encore', 'Un contenu complet', deep, contents.home);
    await createMenu('', null, rootFr);

    const rootEn = await createMenu('Root', null, null, contents.aboutEn);

    await createMenu('Contact', 'Write to us', rootEn, contents.contact);

    await ConnectionProvider.get().createCommand(`UPDATE \`${TABLE_PREFIX}contents\` SET \`dateUpdate\` = '2026-03-04 23:30:00'`).execute();
    await ConnectionProvider.get().createCommand(`UPDATE \`${TABLE_PREFIX}tags\` SET \`dateUpdate\` = '2026-01-02 00:10:00'`).execute();

    return { slugs, contents, tags, exampleHostId, sitemapXeo };
}

/**
 * Write the site of the measure of blackcube/ssr: the SEO site, each element given a type whose handler is the route
 * `page`, the paths without their leading slash — a request is looked up by its path without it — and two redirects.
 */
export async function buildSsrSite(files: ISeoFiles, measured: IMeasuredFiles): Promise<ISeoSite> {
    const site = await buildSeoSite(files, measured);
    const type = new Models.Type();

    type.setName('Page');
    type.setHandler('page');
    await type.save();
    await ConnectionProvider.get().createCommand(`UPDATE \`${TABLE_PREFIX}contents\` SET \`typeId\` = :id`, { ':id': type.getId() }).execute();
    await ConnectionProvider.get().createCommand(`UPDATE \`${TABLE_PREFIX}tags\` SET \`typeId\` = :id`, { ':id': type.getId() }).execute();
    await ConnectionProvider.get().createCommand(`UPDATE \`${TABLE_PREFIX}slugs\` SET \`path\` = TRIM(LEADING '/' FROM \`path\`)`).execute();

    const redirects: Array<[string, string, number]> = [
        ['old-page', 'https://example.org/new-page', 301],
        ['moved', '/a-propos', 302],
    ];

    for (const [path, targetUrl, httpCode] of redirects) {
        const redirect = new Models.Slug();

        redirect.setHostId(1);
        redirect.setPath(path);
        redirect.setTargetUrl(targetUrl);
        redirect.setHttpCode(httpCode);
        redirect.setActive(true);
        await redirect.save();
    }

    return site;
}
