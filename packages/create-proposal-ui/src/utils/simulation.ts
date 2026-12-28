// NOTE: The API endpoint is hardcoded to /api/simulate, which means developers
// must implement the same endpoint structure in their applications for this service to work.

import { AddressType, CHAIN_ID, ErrorResult, SimulationResult } from '@buildeross/types'
import { toHex } from 'viem'

const CHAINS_TO_SIMULATE = [
  CHAIN_ID.ETHEREUM,
  CHAIN_ID.SEPOLIA,
  CHAIN_ID.OPTIMISM,
  CHAIN_ID.BASE,
  CHAIN_ID.BASE_SEPOLIA,
]

export interface SimulateTransactionsParams {
  tokenAddress: AddressType
  treasuryAddress: AddressType
  chainId: CHAIN_ID
  calldatas: string[]
  values: bigint[]
  targets: string[]
}

export async function simulateTransactions(
  params: SimulateTransactionsParams
): Promise<SimulationResult> {
  const { tokenAddress, treasuryAddress, chainId, calldatas, values, targets } = params

  if (!CHAINS_TO_SIMULATE.includes(chainId)) {
    throw new Error(`Chain ${chainId} is not supported for simulation`)
  }

  // Uses fetch because bot protection can't recover from failures in axios requests.
  const response = await fetch('/api/simulate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      tokenAddress,
      treasuryAddress,
      chainId,
      calldatas,
      values: values.map((x) => toHex(x)),
      targets,
    }),
  }).catch(() => {
    throw new Error('Unable to simulate transactions')
  })

  const data = (await response.json().catch(() => null)) as
    | SimulationResult
    | ErrorResult
    | null

  if (!response.ok || !data) {
    throw new Error((data as ErrorResult | null)?.error || 'Simulation failed')
  }

  return data as SimulationResult
}

export function isSimulationSupported(chainId: number): boolean {
  return CHAINS_TO_SIMULATE.includes(chainId)
}
