## 1. Define CSS Custom Property

- [x] 1.1 Add `--pm-font-family: "Helvetica Neue", Helvetica, Arial, sans-serif` to the `.pretty-mermaid-enhanced` selector in `styles.css`

## 2. Replace Hardcoded Font Declarations

- [x] 2.1 Replace all 16 `font-family: "trebuchet ms", verdana, arial, sans-serif` declarations with `font-family: var(--pm-font-family)`, preserving existing `!important` flags

## 3. Verify

- [x] 3.1 Confirm zero occurrences of `"trebuchet ms"` remain in `styles.css`
- [x] 3.2 Rebuild dist (`dist/styles.css` reflects changes)
