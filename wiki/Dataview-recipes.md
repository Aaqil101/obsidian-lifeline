Lifeline does not require Dataview, But every entry is written with bracketed inline fields that Dataview can query.

Query commands run in the order written (`FROM`, then `FLATTEN`, then `WHERE`), so flatten `file.lists` before filtering.

While **Views in notes** is on, the list entries live in the companion data notes (`Channels.data.md`, `Playlists/<name>.data.md`), so queries that read rows should name the output folder or the companion rather than one note. The recipes below work either way: a note with no companion keeps its own lists.

## Every Video Across Playlists and Watch Later

```dataview
TABLE WITHOUT ID v.title AS Video, v.channel AS Channel, v.date AS Added
FROM "95 - Notes/YouTube"
FLATTEN file.lists AS v
WHERE v.title
SORT v.date DESC
```

## All Subscriptions, with Status

The `WHERE` clause uses the ID field, so **Channel ID** must stay on.

```dataview
TABLE WITHOUT ID v.channel AS Channel, v.subscribed_on AS "Subscribed on", v.first_seen AS "First seen", v.status AS Status
FROM "95 - Notes/YouTube"
FLATTEN file.lists AS v
WHERE v.id
```

## Biggest Channels, by Subscribers

This needs the **Subscribers** and **Views** fields on.

```dataview
TABLE WITHOUT ID v.channel AS Channel, v.subscribers AS Subscribers, v.views AS "Total views"
FROM "95 - Notes/YouTube"
FLATTEN file.lists AS v
WHERE v.subscribers
SORT v.subscribers DESC
```

## Watch Later Only

```dataview
LIST WITHOUT ID v.title
FROM "95 - Notes/YouTube"
FLATTEN file.lists AS v
WHERE v.title AND (file.name = "Watch Later" OR file.name = "Watch Later.data")
```

## Saved Playlists Only

```dataview
TABLE file.frontmatter.url AS Link, file.frontmatter.video_count AS Videos
FROM "95 - Notes/YouTube/Playlists"
WHERE saved
```

## Targeting Companion Notes

To query only the bullet rows, target the companion data notes:

```dataview
TABLE WITHOUT ID file.link AS Note, v.title AS Video, v.channel AS Channel
FROM "95 - Notes/YouTube"
WHERE type = "lifeline-data"
FLATTEN file.lists AS v
WHERE v.title
```

Change `95 - Notes/YouTube` to your own **Output folder**.

## Related Pages

- [What gets written](What-gets-written)
- [Views in notes](Views-in-notes)
