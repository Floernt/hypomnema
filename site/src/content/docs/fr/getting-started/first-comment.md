---
title: Premier commentaire
description: Commenter un passage, choisir une catégorie, répondre, retrouver ses commentaires.
sidebar:
  order: 2
---

Ouvrez une note en Aperçu en direct. Un article du web capturé avec l'[Obsidian Web Clipper](https://obsidian.md/clipper) est un bon point de départ : le texte source et vos remarques ne se mélangeront jamais.

## Rédiger le commentaire

Sélectionnez un passage, ou placez simplement le curseur, puis faites un clic droit et choisissez « Commenter la sélection » ou « Commenter ici ». La commande *Commenter la sélection ou le curseur* est aussi accessible depuis la palette. Pour aller plus vite, attribuez-lui un raccourci dans *Paramètres → Raccourcis* : Ctrl+Alt+M, celui de Word, est un bon choix.

La rédaction s'ouvre dans le panneau « Commentaires », à droite, sans masquer le texte. Choisissez au besoin une catégorie (une pastille de couleur), écrivez, puis Ctrl+Entrée. Échap annule.

La zone de saisie s'ouvre au milieu du panneau, pour un nouveau commentaire comme pour une réponse ou une modification. Elle grandit avec le texte, en gardant un peu de place libre sous la dernière ligne ; passé environ 60 % de la hauteur du panneau, elle défile.

## Lier d'autres notes

Un commentaire peut citer une note du coffre comme on le fait dans une note : `[[Note]]`, `[[Note|alias]]`, `[[Note#Titre]]`. En tapant `[[`, une liste des notes s'ouvre sous la zone de saisie et se resserre à mesure que l'on tape. Les flèches parcourent la liste, Entrée ou Tab insère le lien, Échap ferme la liste sans toucher au brouillon. Sur mobile, on choisit la note du doigt.

Dans le panneau et dans la marge, ces liens sont cliquables. Un clic ouvre la note, Ctrl+clic (Cmd+clic sur Mac) l'ouvre dans un nouvel onglet. Un lien vers une note qui n'existe pas encore s'affiche comme dans l'éditeur, en lien non résolu. Survoler un lien en maintenant Ctrl (Cmd) affiche l'aperçu de la note ; la touche se règle dans les options du module principal *Aperçu de page*, à la ligne Hypomnema.

La note citée affiche la note annotée dans son volet *Rétroliens*, car Obsidian lit les liens écrits dans le bloc des annotations (voir [Format de stockage](/fr/advanced/storage-format/#liens-entre-notes)).

Seuls les liens `[[…]]` sont concernés. Un lien Markdown `[texte](note.md)`, une adresse web et une intégration `![[…]]` restent affichés comme du texte, et les alias déclarés dans les propriétés d'une note ne sont pas proposés dans la liste.

## Ce qui se passe dans la note

Le passage est désormais souligné dans la couleur de sa catégorie. Un commentaire posé au curseur, sans sélection, s'affiche comme une petite bulle. Un clic sur l'un ou l'autre ouvre le fil dans le panneau. Le tag de la catégorie est ajouté à la propriété `tags` de la note ; il est retiré quand plus aucun commentaire de cette catégorie n'y figure, sauf si vous l'aviez posé vous-même.

## Répondre, modifier, supprimer

Chaque fil du panneau propose « Répondre », « Modifier » et « Supprimer ». Supprimer un commentaire retire ses marqueurs et laisse le texte source intact. Une confirmation est demandée avant toute suppression, celle d'une réponse comprise ; supprimer une réponse laisse le reste du fil en place. Ctrl+Z annule.

## Le retrouver

Les commentaires sont du texte dans la note : la recherche d'Obsidian les trouve dans tout le coffre. Les tags de catégorie fonctionnent avec `tag:#…`, le volet des tags et Dataview.

Le plugin fonctionne en Aperçu en direct. En mode lecture, les marqueurs sont masqués, mais les passages ne sont pas soulignés. Les fils ne comptent qu'un niveau de réponse, et chaque commentaire n'a qu'une catégorie.

## Ensuite

[Faire la visite](/fr/getting-started/tour/), ou définir [vos propres catégories](/fr/method/categories/).
