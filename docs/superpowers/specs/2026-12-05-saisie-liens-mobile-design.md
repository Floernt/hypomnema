# Hypomnema 0.7.0 : saisie longue, centrage, liens `[[…]]` et boutons mobiles — spec

*2026-12-05. Version visée : 0.7.0. Statut : à relire par Florian.*

## Contexte

Après plusieurs semaines d'usage, quatre défauts d'ergonomie sont apparus. La zone de saisie, fixée à quatre lignes, devient étroite dès qu'un commentaire s'allonge. Elle s'ouvre parfois en bas du panneau, à la limite du visible. Un commentaire ne peut pas lier une note du coffre. Sur mobile, les boutons *Modifier* et *Supprimer* font environ 18 px et se touchent presque, si bien qu'on supprime en voulant modifier.

Décisions déjà prises avec Florian : la zone de saisie se centre à l'ouverture, sur bureau comme sur mobile ; les liens `[[…]]` ont une autocomplétion, sont cliquables et doivent apparaître dans les rétroliens de la note cible ; les boutons mobiles sont agrandis et écartés, et la suppression d'une réponse demande désormais une confirmation.

L'examen du code a fait apparaître trois constats qui structurent la suite.

Le premier est que le panneau détruit et recrée la zone de saisie à chaque rafraîchissement : `render()` commence par `el.empty()` ([src/sidePanel.ts:142-218](../../../src/sidePanel.ts#L142-L218)), notamment environ 300 ms après l'ouverture d'un nouveau commentaire. Tant que ce point n'est pas corrigé, la hauteur, le défilement, le focus et le clavier mobile sautent à chaque redessin. C'est le socle de tous les autres lots.

Le deuxième est qu'`AbstractInputSuggest` n'accepte pas de `textarea`. La doc et le fichier de types le disent dans les mêmes termes : le constructeur prend un `<input>` ou un `div contentEditable` (voir la section de vérification). L'autocomplétion sera donc une liste maison, placée dans le flux sous la zone de saisie, avec les classes `suggestion-item` d'Obsidian pour l'apparence.

Le troisième est que les liens écrits entre `%%` semblent déjà indexés par Obsidian (rétroliens, graphe, renommage), contrairement à l'hypothèse de départ. La doc n'en dit rien et la seule source est le forum. Si un essai manuel le confirme, les rétroliens ne demandent ni miroir ni changement de format.

## Intention

Le commentaire est le lieu où le lecteur pense avec le texte. Il doit pouvoir s'y étendre sans se battre avec une boîte trop petite, le voir s'ouvrir là où son regard se trouve, et le relier au reste de son coffre comme il le ferait dans une note. Le commentaire devient ainsi un nœud du réseau de notes, et non plus une impasse. Rien de tout cela ne doit changer la manière dont les commentaires sont écrits sur le disque : un coffre annoté en 0.6.0 se lit à l'identique en 0.7.0, et inversement.

## Objectifs, non-objectifs, anti-objectifs

**Objectifs.** Une zone de saisie qui grandit avec le texte, jusqu'à un plafond au-delà duquel elle défile. Une zone qui s'ouvre centrée dans le panneau, au-dessus du clavier sur mobile, pour un nouveau commentaire, une réponse ou une modification. Une autocomplétion de `[[` utilisable au clavier comme au doigt. Des liens cliquables dans le panneau et dans la marge, avec l'aperçu au survol si Obsidian le permet. Des rétroliens fiables vers les notes citées. Des boutons de 44 px sur mobile, écartés, et une confirmation avant de supprimer une réponse.

**Non-objectifs.** Un éditeur riche dans le commentaire : seuls les wikiliens `[[…]]` deviennent cliquables, le reste du texte reste affiché tel qu'il est saisi. Les liens Markdown `[texte](url)` et les intégrations `![[…]]` ne sont pas traités dans cette version.

**Anti-objectifs** (échec même si ça marche) :

- changer le format de stockage : `%%[aN%%…%%aN]%%` et le bloc `%% annotations` restent tels quels, sans propriété cachée ni marqueur nouveau ;
- réinterpréter le Markdown des commentaires existants : un astérisque, un dièse ou un tiret saisi en 0.6.0 doit s'afficher de la même façon en 0.7.0 ;
- un clavier mobile qui clignote ou une saisie qui perd des caractères à l'ouverture : si la correction du redessin dégrade la frappe, c'est raté.

## Approches envisagées et retenues

### Lot 0 — Le compositeur survit au redessin

**Retenu.** Dans [src/sidePanel.ts](../../../src/sidePanel.ts), tant que `this.editing` ne change pas, `render()` conserve l'élément `.ma-panel-item` qui porte le compositeur et reconstruit le reste autour de lui (`buildItem`, avec les éléments avant et après conservés), puis restaure `scrollTop`. Le gestionnaire de clic relit le fil au moment du clic (`actions.thread`) au lieu de capturer des positions qui peuvent être périmées après une écriture.

**Écarté.** Retarder ou supprimer le rafraîchissement suivant l'ouverture : on masquerait le symptôme sans traiter les autres redessins (changement de note, écriture concurrente). Sauvegarder puis restaurer le brouillon, la sélection et le focus à chaque redessin : plus fragile, et le clavier mobile se replie quand l'élément focalisé disparaît du DOM, même brièvement.

### Lot 1 — Zone auto-agrandie

**Retenu.** Un module pur `src/composerSize.ts` expose `composerHeight({content, line, available})`. La hauteur vaut le contenu plus une réserve égale au plus grand de deux lignes et de 25 % du contenu, avec un plancher de quatre lignes et un plafond de 60 % de la hauteur du panneau ; au-delà, la zone défile. `fitComposer` mesure le contenu par `scrollHeight` et pose la variable `--ma-area-h` par `setCssProps`, comme le fait déjà la marge ([src/margin.ts:207](../../../src/margin.ts#L207)) ; `styles.css` la lit. Le calcul est appelé à l'insertion, à chaque `input` et dans `onResize()`. La poignée `resize: vertical` disparaît, puisque la zone se dimensionne seule. Fichiers : `composerSize.ts`, [src/ui.ts](../../../src/ui.ts) (`renderComposer`), `sidePanel.ts`, [styles.css](../../../styles.css), `tests/composerSize.test.ts`.

**Écarté : `field-sizing: content`.** La propriété CSS ferait le travail sans JavaScript, mais sa prise en charge par les moteurs embarqués (Electron selon la version d'Obsidian, WebView iOS) n'est pas garantie, elle ne connaît pas de plafond relatif à un conteneur, et le lint CSS du catalogue signale ce type de propriété partiellement prise en charge (CLAUDE.md, pièges du scan).

**Écarté : le miroir CSS.** La technique du `div` caché qui recopie le texte pour mesurer sa hauteur double le DOM et doit reproduire exactement police, retours à la ligne et marges intérieures. `scrollHeight` sur la zone elle-même donne la même mesure sans copie.

### Lot 2 — Centrage à l'ouverture

**Retenu.** Un module pur `src/panelScroll.ts` (`visibleBox`, `centerTop`) calcule la position de défilement qui place la zone au milieu de la partie visible du panneau. Dans `compose()`, la classe `is-composing` ajoute une réserve de 50vh en bas du panneau : sans elle, un fil placé en fin de liste ne peut pas remonter jusqu'au centre. La zone reçoit le focus par `focus({preventScroll: true})`, puis le panneau défile en douceur par `scrollTo`. Le comportement vaut pour un nouveau commentaire, une réponse et une modification. Sur mobile, la partie visible est bornée par `visualViewport`, et un seul recentrage a lieu quand le clavier a fini de monter ; l'écouteur est retiré après usage et à la fermeture de la vue (`this.register`). Le clic sur un passage dans la note garde `block: "nearest"`, pour ne pas déplacer le panneau sans raison. Tests : `tests/panelScroll.test.ts`.

**Écarté : `scrollIntoView({block: "center"})`.** Il fait défiler tous les ancêtres défilables, y compris l'espace de travail sur mobile, et ne tient pas compte du clavier virtuel.

### Lot 3a — Autocomplétion de `[[`

**Retenu.** Un module pur `src/linkQuery.ts` (`linkQueryAt`, qui reconnaît un `[[` ouvert avant le curseur, et `insertLink`, qui insère le lien et replace le curseur) et une liste `src/linkSuggest.ts`. La liste parcourt `vault.getMarkdownFiles()`, classe par `prepareFuzzySearch`, garde vingt résultats et insère le texte produit par `metadataCache.fileToLinktext`. Les flèches déplacent la sélection, Entrée ou Tab choisit, Échap ferme la liste sans annuler le brouillon, et Ctrl/Cmd+Entrée reste l'enregistrement du commentaire. Le choix au toucher se fait sur `pointerdown`, pour devancer la perte de focus de la zone de saisie. L'ensemble est branché par une option `attachSuggest` de `renderComposer`. Tests : `tests/linkQuery.test.ts`.

**Écarté : `AbstractInputSuggest` sur la zone de saisie.** Le constructeur n'accepte qu'un `<input>` ou un `div contentEditable`. Remplacer le `textarea` par un `div contentEditable` ferait perdre le comportement natif de saisie (retours à la ligne, collage en texte brut, correcteur mobile) pour un bénéfice d'apparence que les classes `suggestion-item` donnent déjà. La liste maison est placée dans le flux, sous la zone, plutôt qu'en surimpression : elle reste visible au-dessus du clavier mobile sans calcul de position.

### Lot 3b — Liens cliquables dans le panneau et la marge

**Retenu.** Un module pur `src/wikilinks.ts` (`parseWikilinks`, `extractLinks`) découpe le texte en segments texte et lien, avec cible, titre éventuel (`#…`) et alias (`|…`). `src/linkRender.ts` (`renderText`) construit les segments par `createEl` et nœuds texte : un lien devient un `a.internal-link`, marqué `is-unresolved` si `metadataCache.getFirstLinkpathDest` ne trouve pas de cible. Le clic appelle `workspace.openLinkText`, avec `Keymap.isModEvent` pour respecter Ctrl/Cmd+clic, clic milieu et leurs variantes. Cela remplace l'affichage en texte brut de [src/ui.ts:59](../../../src/ui.ts#L59) et de [src/margin.ts:30-39](../../../src/margin.ts#L30-L39). L'aperçu au survol passe par `registerHoverLinkSource` et le déclenchement de l'événement `hover-link`, isolé dans une seule fonction qu'on peut retirer sans rien casser, puisque sa charge utile n'est pas documentée. L'événement `metadataCache.on("changed")`, enregistré par `registerEvent`, est branché sur le `refresh` existant de `main.ts` pour mettre à jour l'état résolu ou non des liens. Tests : `tests/wikilinks.test.ts`.

**Écarté : `MarkdownRenderer.render`.** Il rendrait les liens cliquables sans code maison, mais il interpréterait aussi tout le reste du Markdown des commentaires existants : un `#` en début de ligne deviendrait un titre, un `*` de l'italique, un `-` une puce. C'est exactement l'anti-objectif. Il impose en outre un `Component` à gérer par fragment rendu, ce qui alourdit chaque redessin du panneau.

**Point d'attention issu de la vérification.** Le fichier de types précise que `MetadataCache.on("changed")` n'est pas émis lors d'un renommage, et renvoie à `Vault.on("rename")`. Si la mise à jour automatique des liens est désactivée chez l'utilisateur, renommer la note cible laisse un lien de commentaire affiché comme résolu jusqu'au prochain rafraîchissement. Le lot 3b ajoute donc aussi `vault.on("rename")` (par `registerEvent`) sur le même `refresh`.

### Lot 3c — Rétroliens

**Retenu.** Si Obsidian indexe déjà les liens écrits entre `%%`, le lot se réduit à des tests d'aller-retour de `[[a|b]]` et `[[a#h]]` dans `tests/syntax.test.ts`, pour s'assurer que l'analyseur ne casse pas ces formes, et à une page `site/…/advanced/storage-format.md` (fr et en) qui documente le comportement.

**Résultat de l'essai (2026-12-05, bureau).** Florian a écrit `[[Note]]` dans un commentaire, donc à l'intérieur du bloc `%% annotations … %%` : la note annotée apparaît dans le volet Rétroliens de la note cible. Les rétroliens fonctionnent nativement ; ni miroir ni changement de format. Le plan B n'est pas retenu. Les tests de `tests/syntax.test.ts` (bloc « liens [[…]] dans les commentaires ») vérifient l'aller-retour octet pour octet de `[[a]]`, `[[a|b]]`, `[[a#h]]` et `[[a#h|b]]` dans un commentaire, une réponse et des lignes de suite, et que la ligne d'ouverture du bloc reste exactement `%% annotations` : d'après un rapport du forum, un lien placé sur la ligne d'ouverture d'un commentaire `%%` est corrompu par Obsidian au renommage.

**Reste non vérifié.** Le renommage de la note cible avec la mise à jour automatique des liens activée (réécriture des liens du commentaire, intégrité des marqueurs `%%`), l'apparition dans le graphe, les formes `|alias` et `#titre` et les liens placés en réponse ou en ligne de suite n'ont pas été contrôlés dans Obsidian, seulement par les tests de l'analyseur. L'essai sur mobile reste à faire.

**Écarté : un miroir des liens hors des `%%`.** Recopier les liens d'un commentaire dans le corps visible de la note, sous le bloc d'annotations par exemple, rendrait l'indexation certaine, mais modifierait le texte de la note, créerait une seconde source de vérité à tenir synchronisée et pourrait se désynchroniser après un Ctrl+Z.

**Écarté : un changement de format.** Sortir le texte des commentaires des `%%` ou ajouter un marqueur dédié aux liens violerait l'anti-objectif et casserait les coffres existants.

**Plan B, si l'essai échoue.** Une propriété `hypomnema-links` dans le frontmatter, qui liste les cibles des liens des commentaires de la note et qu'Obsidian indexe comme liens de propriété (`CachedMetadata.frontmatterLinks`). Elle est maintenue par `fileManager.processFrontMatter`, sur le modèle de `syncTagsFile` ([src/actions.ts:142-164](../../../src/actions.ts#L142-L164)). Inconvénients : la propriété est visible dans la note, et elle peut dériver après un Ctrl+Z qui rétablit un commentaire sans repasser par le plugin. Le plan B est à revalider avec Florian avant d'être lancé.

### Lot 4 — Boutons mobiles et confirmation

**Retenu.** Dans [styles.css](../../../styles.css), sous `.is-mobile` : écart de 12 px entre les boutons, `.ma-actions .ma-btn` à 44 × 44 px au minimum, icône à `var(--icon-m)`, sans `!important`. Dans [src/actions.ts](../../../src/actions.ts), le court-circuit qui supprimait une réponse sans confirmation est retiré ; une nouvelle clé `confirmDeleteReply` (fr et en) entre dans [src/i18n.ts](../../../src/i18n.ts) et la `ConfirmModal` existante est réutilisée. La confirmation vaut aussi sur bureau, par cohérence *(mon choix)*.

**Écarté : agrandir les boutons partout.** Sur bureau, la souris n'a pas besoin de cibles de 44 px et le panneau perdrait de la place. **Écarté : une variable Obsidian de taille tactile.** Il n'en existe pas (voir la section de vérification) ; 44 px et 12 px sont donc les seules valeurs littérales de ce chantier.

## Conformité aux Plugin guidelines

Page relue en entier : [Plugin guidelines](https://docs.obsidian.md/Plugins/Releasing/Plugin+guidelines). Le code actuel des zones touchées est déjà conforme : la vue est retrouvée par `getLeavesOfType` et `instanceof` ([src/main.ts:167](../../../src/main.ts#L167)), et il n'y a ni `innerHTML`, ni `.style.`, ni `console.`, ni `activeLeaf`, ni détachement de leaves à la désactivation. Les règles ci-dessous sont des consignes obligatoires de chaque lot et des points de relecture.

| Règle | Lots concernés | Consigne |
|---|---|---|
| *Avoid `innerHTML`, `outerHTML` and `insertAdjacentHTML`* | 3a, 3b | Le texte d'un commentaire et les noms de notes sont de la saisie utilisateur : liens et suggestions construits uniquement par `createEl`, `createSpan` et nœuds texte ; vidage par `el.empty()`. C'est le risque principal de ce chantier. |
| *No hardcoded styling* | 1, 2, 3a, 4 | Aucun `el.style.*`. Hauteur de la zone : variable `--ma-area-h` posée par `setCssProps`, lue dans `styles.css`. États par classes (`is-capped`, `is-composing`). Couleurs et tailles par variables Obsidian (`--icon-m`, `--background-modifier-hover`…) ; seules valeurs littérales : 44 px et 12 px des cibles tactiles, faute de variable existante. |
| *Clean up resources when plugin unloads* | 0, 2, 3a, 3b | `metadataCache.on("changed")` et `vault.on("rename")` par `registerEvent`. Écouteur `visualViewport` retiré après usage et à la fermeture de la vue (`this.register`). Minuteries par `contentEl.win.setTimeout`, annulées à `onClose`. Les écouteurs posés sur des éléments du panneau disparaissent avec eux. |
| *Avoid managing references to custom views* | 0, 2 | Ne pas stocker le panneau dans un champ du plugin ; continuer à passer par `panels()`. |
| *Don't detach leaves in `onunload`* | tous | Ne rien ajouter à `onunload`. |
| *Avoid using global app instance* | tous | `this.app` ou `plugin.app`, jamais `app` ni `window.app`. |
| *Avoid unnecessary logging to console* | tous | Aucun `console.*`, y compris un reste de débogage. |
| *Prefer the Editor API…*, *Prefer `Vault.process`…*, *Prefer `processFrontMatter`…* | 4, 3c plan B | La suppression reste une `editor.transaction`. Si le plan B est retenu : `processFrontMatter` uniquement, pas de YAML écrit à la main. |
| *Avoid iterating all files to find a file by its path* | 3a, 3b | Résolution d'un lien par `metadataCache.getFirstLinkpathDest`, jamais par `getFiles().find`. `getMarkdownFiles()` ne sert qu'à lister les suggestions, ce que la règle ne vise pas. |
| *Use sentence case in UI* | 4 | Clé `confirmDeleteReply` et tout libellé ajouté en casse de phrase, en anglais et en français. |
| *Avoid setting a default hotkey for commands* | 3a | Aucune commande nouvelle. Flèches, Entrée, Tab et Échap sont gérées dans le `keydown` de la zone de saisie, pas comme raccourcis de commande. |
| Mobile : *Node and Electron APIs*, *Lookbehind in regular expressions* | 3a, 3b | Aucune API Node ou Electron ; aucune expression régulière à lookbehind (iOS < 16.4). |
| *Prefer `const` and `let`*, *Prefer async/await over Promise* | tous | Pas de `var`, pas de chaînes `.then()`. |
| *Change or reconfigure editor extensions* | 3b | La marge reste dans l'extension existante ; aucun nouveau tableau d'extensions. |

Sans objet ici : titres des réglages (`setHeading`), `normalizePath`, Adapter API, noms de classes du modèle, types de rappel des commandes.

**Hors de cette page, mais vérifié par le scan** (CLAUDE.md) : pas de `!important`, pas de `text-decoration-*` (un lien non résolu se distingue par `border-bottom` ou par la couleur), et toute API comparée au `minAppVersion` 1.7.2 par `obsidianmd/no-unsupported-api`. La page ne parle pas des fenêtres détachées, mais le code nouveau du panneau utilise `contentEl.win` et `contentEl.doc` plutôt que `window` et `document`.

**Deux risques de revue que la page ne tranche pas** : l'aperçu au survol repose sur un événement `hover-link` dont la charge utile n'est pas documentée ; la liste de suggestions réutilise les classes `suggestion-item` sans passer par `AbstractInputSuggest`.

## Vérification dans la doc officielle

Consultée le 2026-12-05. Les versions d'apparition viennent de la [référence de l'API TypeScript](https://docs.obsidian.md/Reference/TypeScript+API) et des annotations `@since` de `node_modules/obsidian/obsidian.d.ts` (paquet `obsidian` 1.14.4). Le `minAppVersion` du manifest est 1.7.2.

| Point | Page consultée | Conclusion |
|---|---|---|
| `AbstractInputSuggest` : éléments acceptés | [AbstractInputSuggest](https://docs.obsidian.md/Reference/TypeScript+API/AbstractInputSuggest) | Le constructeur « accepts an `<input>` text box or a contenteditable div » ; le type est `HTMLInputElement \| HTMLDivElement`. Pas de `textarea`. Classe `@since 1.4.10`, inférieure à 1.7.2. Confirme l'écart de cette API et la liste maison du lot 3a. |
| `MarkdownRenderer.render` | [MarkdownRenderer.render](https://docs.obsidian.md/Reference/TypeScript+API/MarkdownRenderer/render) | « Renders Markdown string to an HTML element » : rend tout le Markdown, ce qui fonde son écart. Aucune version indiquée pour la méthode, ni sur la page ni dans `obsidian.d.ts` (la classe est `@since 0.9.7`, l'ancienne `renderMarkdown` est dépréciée au profit de `render`). Sans incidence, puisque l'API n'est pas retenue. |
| `Workspace.openLinkText` | [Workspace.openLinkText](https://docs.obsidian.md/Reference/TypeScript+API/Workspace/openLinkText) | Signature `(linktext, sourcePath, newLeaf?: PaneType \| boolean, openViewState?)`. `@since 0.16.0`. Compatible. Le paramètre `newLeaf` reçoit directement le retour de `Keymap.isModEvent`. |
| `Plugin.registerHoverLinkSource` | [Plugin.registerHoverLinkSource](https://docs.obsidian.md/Reference/TypeScript+API/Plugin/registerHoverLinkSource) | « Registers a view with the 'Page preview' core plugin as an emitter of the 'hover-link' event. » `@since 1.1.0`. Compatible. `HoverLinkSource` ne contient que `display` et `defaultMod`. La page ne décrit pas les champs de l'événement `hover-link` (voir la liste suivante). |
| `MetadataCache.getFirstLinkpathDest` | [MetadataCache.getFirstLinkpathDest](https://docs.obsidian.md/Reference/TypeScript+API/MetadataCache/getFirstLinkpathDest) | « Get the best match for a linkpath. » Retourne `TFile \| null`. `@since 0.12.5`. Compatible ; sert à marquer `is-unresolved`. |
| `MetadataCache.fileToLinktext` | [MetadataCache.fileToLinktext](https://docs.obsidian.md/Reference/TypeScript+API/MetadataCache/fileToLinktext) | Produit le nom seul si le nom de fichier est unique, le chemin complet sinon ; option `omitMdExtension`. Aucune version indiquée, ni sur la page ni dans `obsidian.d.ts`. Compatibilité non établie par la doc : confiée à la règle `obsidianmd/no-unsupported-api` du lint. |
| `prepareFuzzySearch` | [prepareFuzzySearch](https://docs.obsidian.md/Reference/TypeScript+API/prepareFuzzySearch) | Construit une fonction de recherche floue ; la page avertit que les performances peuvent souffrir au-delà de quelques milliers d'appels et propose `prepareSimpleSearch`. Aucune version indiquée. Compatibilité confiée au lint. Pour un coffre de plusieurs milliers de notes, un essai de fluidité est à faire. |
| `Keymap.isModEvent` | [Keymap.isModEvent](https://docs.obsidian.md/Reference/TypeScript+API/Keymap/isModEvent) | « Translates an event into the type of pane that should open » : `'tab'` (Ctrl/Cmd ou clic milieu), `'split'` (Ctrl/Cmd+Alt), `'window'` (Ctrl/Cmd+Alt+Maj). `@since 0.16.0`. Compatible. |
| `MetadataCache.on("changed")` | `obsidian.d.ts` (méthode non consultée en ligne) | « Note: This is not called when a file is renamed », avec renvoi à `Vault.on('rename')`. D'où l'ajout de l'écoute `rename` au lot 3b. |
| `CachedMetadata.frontmatterLinks` | [CachedMetadata.frontmatterLinks](https://docs.obsidian.md/Reference/TypeScript+API/CachedMetadata/frontmatterLinks) | Propriété `FrontmatterLinkCache[]` facultative, sans description. `@since 1.4.0`. Compatible. Fonde le plan B du lot 3c ; que ces liens alimentent le volet Rétroliens n'est pas écrit sur la page. |
| `FileManager.processFrontMatter` | [FileManager.processFrontMatter](https://docs.obsidian.md/Reference/TypeScript+API/FileManager/processFrontMatter) | Lit, modifie et enregistre le frontmatter de façon atomique. `@since 1.4.4` dans `obsidian.d.ts`. Compatible. |
| `setCssProps` | [HTML elements](https://docs.obsidian.md/Plugins/User+interface/HTML+elements) ; la page de référence `HTMLElement/setCssProps` n'existe pas | La méthode est déclarée dans `obsidian.d.ts` (augmentation globale de `HTMLElement`), sans `@since`. La page *HTML elements* recommande `styles.css`, `cls` et `toggleClass`, sans parler de `setCssProps`. Son usage pour poser une variable CSS repose sur l'existant ([src/margin.ts:207](../../../src/margin.ts#L207), [src/main.ts:21](../../../src/main.ts#L21)), qui a déjà passé le scan, et non sur la doc. |
| Page *Mobile development* | [Mobile development](https://docs.obsidian.md/Plugins/Getting+started/Mobile+development) | Couvre `this.app.emulateMobile(true)`, l'inspection sur appareil, la détection de plateforme et deux pièges : API Node et Electron absentes sur mobile, lookbehind seulement à partir d'iOS 16.4. Ne dit rien du clavier virtuel, de `visualViewport` ni des cibles tactiles. |
| Variables CSS d'icônes | [Icons](https://docs.obsidian.md/Reference/CSS+variables/Foundations/Icons) | `--icon-xs` 14px, `--icon-s` 16px, `--icon-m` 18px, `--icon-l` 18px, `--icon-xl` 32px, plus `--icon-size`, `--icon-color*`, `--clickable-icon-radius`. Aucune variable de taille de cible tactile : les 44 px et 12 px restent littéraux. |
| Commentaires `%%` | [Basic formatting syntax](https://obsidian.md/help/syntax) (aide utilisateur, hors docs.obsidian.md) | La section *Comments* décrit l'affichage (visible en mode édition seulement, blocs, marqueurs) et ne dit rien de l'indexation des liens, des rétroliens, du graphe ni du renommage. |

### Non couvert par la doc, à tester à la main

Les points suivants ne figurent dans aucune page consultée. Ils ne sont pas vérifiés et la spec ne les présente pas comme tels.

L'indexation des liens écrits entre `%%` : qu'ils apparaissent dans le volet Rétroliens, dans le graphe, et qu'ils soient réécrits lors d'un renommage de la note cible. La seule source est le forum ; c'est l'objet du protocole d'essai ci-dessous, dont dépend le lot 3c. *Mise à jour du 2026-12-05 :* l'apparition dans le volet Rétroliens est constatée à la main sur bureau, ce qui reste un essai et non une garantie documentée ; le graphe, le renommage et le mobile ne sont pas encore essayés.

Le clavier virtuel mobile et `visualViewport` : la manière dont Obsidian redimensionne sa fenêtre quand le clavier monte, le moment où le clavier a fini de monter, et la fiabilité de `visualViewport` sur iOS et Android dans l'application. `emulateMobile` ne simule pas le clavier ; seul un essai sur appareil réel tranche.

La charge utile de l'événement `hover-link` : les champs attendus par le module *Aperçu de page* (`event`, `source`, `hoverParent`, `targetEl`, `linktext`, `sourcePath` selon l'usage courant) ne sont pas documentés. Le code les isole dans une fonction unique ; si l'aperçu ne s'affiche pas ou si la revue le signale, la fonction est retirée sans autre effet.

La taille des cibles tactiles : ni les guidelines ni la page mobile ne fixent de minimum. Les 44 px retenus suivent l'usage courant des recommandations d'iOS et du web, pas une règle d'Obsidian.

## Protocole d'essai manuel des rétroliens

Environ dix minutes, à faire par Florian. Seul le lot 3c en dépend.

Dans une note annotée, écrire `[[Note]]`, `[[Note|alias]]` et `[[Note#titre]]` à quatre endroits : un commentaire racine, une réponse, une ligne de suite d'un commentaire, et une ligne de suite placée après une ligne vide. Ouvrir ensuite la note cible et contrôler, pour chaque forme et chaque endroit, que la note annotée apparaît dans le volet Rétroliens (liens, et non seulement mentions non liées), puis que le lien figure dans le graphe. Renommer enfin la note cible, avec la mise à jour automatique des liens activée, et vérifier que chaque lien du commentaire est réécrit proprement, que les marqueurs `%%` restent intacts et que le panneau d'hypomnema affiche toujours le fil. Faire l'essai sur bureau, puis sur mobile.

Si tout passe, le lot 3c se limite aux tests de non-régression et à la documentation. Si un cas échoue, on note lequel et on revient vers Florian avant d'engager le plan B.

## Vérification de bout en bout

**Automatique, après chaque lot** : `npm run lint` sans erreur, `npm test`, `npm run build`. Avant la fusion de `dev` dans `main`, scan de la branche `dev` sur le catalogue Obsidian.

**Sur bureau** (Florian) : saisir des textes de 3, 20 et 80 lignes, et constater la réserve visible, le plafond puis le défilement interne. Taper dès l'ouverture de la zone sans perdre de caractère ni le curseur. Ouvrir un nouveau commentaire, une réponse et une modification sur un fil placé en haut, au milieu et en fin de liste, et constater le centrage. Taper `[[`, parcourir la liste au clavier, choisir par Entrée et par Tab, fermer par Échap sans perdre le brouillon. Cliquer et Ctrl+cliquer sur un lien dans le panneau et dans la marge ; survoler un lien avec l'aperçu de page actif ; renommer une note citée et vérifier l'état du lien. Supprimer une réponse, confirmer, puis annuler par Ctrl+Z.

**Sur mobile réel** : aucun clignotement du clavier à l'ouverture, zone centrée au-dessus du clavier, liste de suggestions utilisable au doigt, boutons de 44 px nettement écartés, confirmation avant la suppression d'une réponse.

## Ce qui reste à Florian

~~L'essai manuel des rétroliens, et la décision sur le plan B s'il échoue.~~ Fait le 2026-12-05 sur bureau : rétroliens natifs, plan B non retenu. Restent la suite du protocole (graphe, renommage avec mise à jour des liens, formes `|alias` et `#titre`, essai sur mobile) et les essais mobiles des autres lots. La confirmation avant de supprimer une réponse vaut aussi sur bureau ; les boutons modifier et supprimer sont désormais écartés sur bureau également.

---
