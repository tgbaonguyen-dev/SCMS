import { managementRecordPath } from '@/features/management/managementQuery'
import { httpRequest } from '@/lib/http/httpClient'
import type { PagedResult } from '@/types/api.types'
import type { BackendRoomDto, BackendRoomEquipmentDto } from './supportApi'

interface RoomEquipment extends BackendRoomEquipmentDto {
  totalQty: number
  brokenQty: number
  unit: string
}

export interface FacilityRoomDetail extends BackendRoomDto {
  equipments: RoomEquipment[]
}

const path = '/api/rooms'
const pageSize = 100

export async function listFacilityReportRooms(signal: AbortSignal) {
  const rooms: BackendRoomDto[] = []
  for (let page = 1; ; page += 1) {
    const result = await httpRequest<PagedResult<BackendRoomDto>>(path, {
      auth: true, signal, query: { page, pageSize },
    })
    rooms.push(...result.items)
    if (result.items.length === 0 || result.page * result.pageSize >= result.totalCount) return rooms
  }
}

export function getFacilityReportRoom(id: number, signal: AbortSignal) {
  return httpRequest<FacilityRoomDetail>(managementRecordPath(path, id), { auth: true, signal })
}
