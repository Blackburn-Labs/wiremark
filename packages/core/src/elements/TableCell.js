// @ts-check
import { FILLER_STYLES } from './common.js';
import { SPACING } from '../metrics.js';

/**
 * TableCell is a row container for text, actions, and inputs. The resolver turns
 * its label/filler shorthand into an implicit Typography child, so normal layout
 * measures and places both shorthand text and explicitly nested content.
 * Equal-flex siblings divide their TableRow into aligned columns. Alignment
 * packs a non-flexing group; a label-only cell's implicit text fills the inner
 * width and uses its own text anchor to retain the shorthand's alignment.
 * @type {import('./common.js').ComponentDef}
 */
export default {
  name: 'TableCell',
  tier: 'v1.0',
  category: 'content',
  container: true,
  text: true,
  props: {
    align: { type: 'enum', values: ['left', 'center', 'right'], default: 'left' },
    filler: { type: 'enum', values: FILLER_STYLES },
  },
  keyless: [{ kind: 'literal', to: 'label' }],
  notes: 'Row container for text, buttons, icons, and inputs. Equal-flex cells '
    + 'split the row width; align packs nested content left, center, or right. '
    + 'Keyless label/filler becomes implicit text; an empty cell defaults to Cell.',

  flex: true,
  block: false,
  layoutSpec: (node) => ({
    axis: 'row', pad: SPACING, gap: SPACING,
    mainAlign: node.props.align === 'right' ? 'end' : node.props.align === 'center' ? 'center' : 'start',
  }),
};
