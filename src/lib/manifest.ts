import { z } from 'astro:schema';
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import yaml from 'js-yaml';

export const ManifestSchema = z.object({
  title: z.string(),
  subtitle: z.string().optional(),
  language: z.string().default('no'),
  password_env: z.string().default('PROJECT_PASSWORD'),
  sections: z.array(
    z.object({
      path: z.string(),
      title: z.string().optional(),
    })
  ).optional(),
});

export type Manifest = z.infer<typeof ManifestSchema>;

const _cache = new Map<string, Manifest>();

export function loadManifest(contentDir?: string, language?: string): Manifest {
  const lang = language || 'no';
  if (_cache.has(lang)) return _cache.get(lang)!;

  const dir = contentDir || join(process.cwd(), 'src', 'content');

  // For non-default languages, try the localized manifest first
  let manifestPath: string | null = null;
  if (lang !== 'no') {
    const localizedPath = join(dir, `publish.${lang}.yaml`);
    if (existsSync(localizedPath)) {
      manifestPath = localizedPath;
    }
  }

  // Fall back to default manifest
  if (!manifestPath) {
    manifestPath = join(dir, 'publish.yaml');
  }

  if (!existsSync(manifestPath)) {
    const fallback: Manifest = {
      title: 'Untitled Document',
      language: lang,
      password_env: 'PROJECT_PASSWORD',
    };
    _cache.set(lang, fallback);
    return fallback;
  }

  const raw = readFileSync(manifestPath, 'utf-8');
  const data = yaml.load(raw);
  const manifest = ManifestSchema.parse(data);
  _cache.set(lang, manifest);
  return manifest;
}

export function resetManifestCache(): void {
  _cache.clear();
}
