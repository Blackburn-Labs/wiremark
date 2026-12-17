# Sharing and editing online

Open [Wiremark Editor](https://editor.wiremark.dev/) to edit source and preview
it in your browser. Use **File > Share link... > Copy link** to send someone an
editable copy of the current wireframe. The link is a snapshot: later edits do
not update it, so generate a new link to share a new version.

Share links also work in docs, issues, and social posts. For example:

```wireframe
Wireframe #hello mobile
  Typography h4 "Hello, wiremark"
  Button "Edit me"
```

[Edit this example online](https://editor.wiremark.dev/#wm=v1.H4sIAAAAAAAAEwvPLEpNK0rMTVVQzkjNyclXyM1PysxJ5VJQCKksyE8vSizIqFTIMFFQ8gDJ6iiUA9XnJhZlKwFVOJWWlOTnKSi5pmSWKOSmKnEBADZT2MZNAAAA)

## Generate a link from source

An AI agent or a script can generate a link directly from a `.wiremark` file,
without opening the editor or uploading the source. Save the text as UTF-8,
without the surrounding Markdown fence, then run this with Node 18+ (no npm
packages required):

```sh
node --input-type=module - example.wiremark <<'JS'
import { readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';

const source = readFileSync(process.argv[2]);
new TextDecoder('utf-8', { fatal: true }).decode(source);
if (source.length > 100_000) throw new Error('Source exceeds 100,000 UTF-8 bytes');
const payload = gzipSync(source).toString('base64url');
const url = `https://editor.wiremark.dev/#wm=v1.${payload}`;
if (url.length > 8_000) throw new Error('Share URL exceeds 8,000 characters');
console.log(url);
JS
```

Replace `example.wiremark` with your file path. The command prints a complete
URL; use it as a Markdown link such as `[Edit online](generated-url)`. The
UTF-8 check rejects invalid input bytes; the original bytes, including Unicode,
indentation, comments, and line endings, are preserved when compressed.

The [agent skill and instruction guides](llm-guides.md) teach agents this same
format, so they can return an **Edit online** link alongside generated source.

## Link format

```text
https://editor.wiremark.dev/#wm=v1.<payload>
```

The `v1.` prefix identifies the encoding version. The payload is the raw source
encoded as UTF-8, compressed with **gzip**, then encoded as **Base64URL without
padding** (`-` and `_` instead of `+` and `/`, with no trailing `=`). Do not encode
the Markdown fence or use raw DEFLATE, ordinary Base64, or plain URL escaping.
The fragment starts with `#wm=`; it is not a query parameter.

In the editor repository, `node scripts/share-link.mjs example.wiremark`
(Node 22+) generates the same format. The standalone command above works
without that repository and also works with the language CLI's Node 18 minimum.

## What happens when a link opens

- The editor opens an editable copy with no file attached. Save it to keep a
  `.wiremark` file; generating a share link does not save your current file.
- A link opened in an existing tab keeps any unsaved work and shows a notice
  instead of replacing it. Save first or open the link in a new tab. If the
  document changes while the link is decoding, that document is kept too.
- A malformed, truncated, oversized, or unsupported-version link shows a
  dismissible notice and leaves the current document intact.
- The editor removes the incoming share fragment from the address bar before
  analytics loads, and also consumes share fragments arriving in an existing
  tab before analytics/history listeners see them. Refreshing the cleaned URL
  starts the starter document, so keep the original link or save a file.

## Size and privacy

The full generated URL may contain at most **8,000 characters**, and the source
may contain at most **100,000 UTF-8 bytes**. The editor enforces the latter while
decompressing, too. A social platform or link service may accept shorter URLs.
If a document is too large, share the `.wiremark` file instead.

The URL contains the entire source. Gzip and Base64URL are reversible, so anyone
with the link can read and edit its contents. Only include source you intend to
share, especially in public examples. The fragment is not sent in the request
to the editor's server, and link generation needs no backend or upload.
