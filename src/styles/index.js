// Office styles: each one redraws walls, floors and furniture in its own
// shapes. A theme in decor-items.js (THEMES.office) picks one with `style`.
// To add a style: copy tuscan.js, change the drawings, list it here and add
// a theme that uses it.
import tuscan from './tuscan.js'
import glass from './glass.js'
import guild from './guild.js'
import hall from './hall.js'

export const STYLES = {tuscan, glass, guild, hall}
