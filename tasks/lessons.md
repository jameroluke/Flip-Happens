# Project lessons

- When the user names the Flip-Happens project folder, keep the editable source there, even if the first prototype was created in a temporary chat workspace.
- Carry the requested game identity through the title, menus, levels, artwork, status text and hosted version. Retheming requires more than a title replacement.
- The user's screenshot clarification overrides the earlier connected-cluster interpretation: a match requires at least three identical tiles in a straight horizontal or vertical line. Three-cell L shapes and 2x2 blocks must not match.
- Only tiles belonging to qualifying straight lines may clear. Merge overlapping or touching valid same-type lines, but leave dangling neighbors untouched and count every matched tile once.
- Keep input selection and match detection separate: a drag may bend through same-type adjacent tiles, but the resulting matches must contain straight runs. Test the user's concrete counterexample rather than only restating the written rule.
- Animate all matched cells in the same phase. Remove stale flip/fall classes before match feedback so selected and newly refilled tiles cannot override the clear animation.
- Track fall distance from each tile's source row, including new tiles above the board. Repeated tile types can hide real movement when only the cell values are compared. Scale the animation by the rendered row spacing.
- A flip that creates no match must restore the entire selected path to its pre-action state. Keep the existing one-move cost unless the user changes it, and never roll back a successful action after its cascades finish.
- The user rejected four different space icons as confusing, then found the polygon too similar to the square. Use two strongly contrasting silhouettes: rounded squares and circles. Preserve the approved square geometry, keep paired geometry identical, and use four distinct hues: blue/hot pink squares and green/amber circles.
- Earned skills need explicit unlock rules, visible charges, cancellable targeting and matching keyboard/touch behavior. Calculate rewards from actual straight runs/intersections rather than the total size of a connected group.
- Monetization in this prototype is explicitly mocked: never connect payment/ad SDKs or request payment details. Grant demo rewards only after confirmed purchases or completed-and-claimed ads, cancel unfinished flows cleanly, and preserve the current board when adding moves.
