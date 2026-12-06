---
title: First comment
description: Comment on a passage, pick a category, reply, find your comments again.
sidebar:
  order: 2
---

Open a note in Live Preview. A web article saved with the [Obsidian Web Clipper](https://obsidian.md/clipper) is a good place to start: the source text and your remarks will never get mixed up.

## Write the comment

Select a passage, or just place the cursor, then right-click and choose *Comment on selection* or *Comment here*. You can also run the command *Comment on selection or cursor* from the palette. For speed, give it a hotkey in *Settings → Hotkeys*; Ctrl+Alt+M, the Word shortcut, works well.

The draft opens in the *Comments* panel on the right, so the text stays visible. Pick a category if you want one (a coloured chip), write, then press Ctrl+Enter. Esc cancels.

The text box opens in the middle of the panel, for a new comment as well as for a reply or an edit. It grows with your text, keeping some free space below the last line; past about 60% of the panel's height, it scrolls.

## Link to other notes

A comment can link to a note in your vault just as a note does: `[[Note]]`, `[[Note|alias]]`, `[[Note#Heading]]`. Type `[[` and a list of notes opens below the text box, narrowing as you type. The arrow keys move through the list, Enter or Tab inserts the link, and Esc closes the list without touching your draft. On mobile, tap the note you want.

In the panel and in the margin, these links are clickable. A click opens the note; Ctrl+click (Cmd+click on Mac) opens it in a new tab. A link to a note that does not exist yet looks the same as in the editor, as an unresolved link. Hover a link while holding Ctrl (Cmd) to see a preview of the note; the key is set in the options of the *Page preview* core plugin, on the Hypomnema line.

The linked note lists the annotated note in its *Backlinks* pane, because Obsidian reads the links written in the annotations block (see [Storage format](/advanced/storage-format/#links-between-notes)).

Only `[[…]]` links are handled. A Markdown link `[text](note.md)`, a web address and an embed `![[…]]` are shown as plain text, and aliases set in a note's properties are not offered in the list.

## What happens in the note

The passage is now underlined in the category's colour. A comment placed at the cursor, with no selection, shows as a small bubble. Click either one to open its thread in the panel. The category's tag is added to the note's `tags` property, and removed when no comment of that category remains, unless you had set the tag yourself.

## Reply, edit, delete

Each thread in the panel offers *Reply*, *Edit* and *Delete*. Deleting a comment removes its markers and leaves the source text untouched. You are asked to confirm before anything is deleted, replies included; deleting a reply leaves the rest of the thread in place. Ctrl+Z undoes.

## Find it again

Comments are text inside the note, so Obsidian's search finds them across the vault. Category tags work with `tag:#…`, the tags pane and Dataview.

The plugin works in Live Preview. In reading view the markers are hidden, but passages are not underlined. Threads have a single level of replies, and each comment has a single category.

## Next

[Take the tour](/getting-started/tour/), or set up [your own categories](/method/categories/).
