// Output of laptop-only jobs goes to data/ and to content/derived/, which is committed so CI can use it.
import { writeFile } from 'node:fs/promises';

export async function writeBoth(name, text) {
  await writeFile(new URL(`../../data/${name}`, import.meta.url), text);
  await writeFile(new URL(`../../content/derived/${name}`, import.meta.url), text);
}
