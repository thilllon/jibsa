import type { Mount, ProductCategory } from '../../../types.ts'
import type { ModelProps } from './Mat.tsx'
import { Bed, Blind, Chair, Curtain, Desk, Rug, Shelf, Sofa, Storage, Table } from './Furniture.tsx'
import { Appliance, Faucet, Generic, KitchenRun, Plant, Shower, Sink, Toilet } from './Fixtures.tsx'
import { Camera, Climate, Hub, Light, Lock, Plate, Robot, Router, Sensor, Speaker } from './Devices.tsx'

export { LookProvider, type Look, type ModelProps } from './Mat.tsx'
export { lightShape } from './Devices.tsx'

/** 카테고리 → 절차적 모델 */
export function SpotModel({ category, mount, ...props }: ModelProps & { category: ProductCategory; mount: Mount }) {
  switch (category) {
    case 'sofa':
      return <Sofa {...props} />
    case 'bed':
      return <Bed {...props} />
    case 'table':
      return <Table {...props} />
    case 'desk':
      return <Desk {...props} />
    case 'chair':
      return <Chair {...props} />
    case 'storage':
    case 'built-in':
      return <Storage {...props} />
    case 'shelf':
      return <Shelf {...props} />
    case 'rug':
      return <Rug {...props} />
    case 'curtain':
      return <Curtain {...props} />
    case 'blind':
      return <Blind {...props} />
    case 'decor':
      return /식물|화분|plant|나무/i.test(props.hint) || !props.hint ? <Plant {...props} /> : <Generic {...props} />
    case 'toilet':
      return <Toilet {...props} />
    case 'sink':
      return <Sink {...props} />
    case 'faucet':
      return <Faucet {...props} />
    case 'shower':
      return <Shower {...props} />
    case 'kitchen-cabinet':
      return <KitchenRun {...props} />
    case 'appliance':
      return <Appliance {...props} />
    case 'lighting':
      return <Light {...props} mount={mount} />
    case 'switch':
      return <Plate {...props} />
    case 'outlet':
      return <Plate {...props} outlet />
    case 'sensor':
      return <Sensor {...props} />
    case 'hub':
      return <Hub {...props} />
    case 'network':
      return <Router {...props} />
    case 'speaker':
      return <Speaker {...props} />
    case 'camera':
      return <Camera {...props} mount={mount} />
    case 'lock':
      return <Lock {...props} />
    case 'robot':
      return <Robot {...props} />
    case 'climate':
      return <Climate {...props} />
    default:
      return <Generic {...props} />
  }
}
