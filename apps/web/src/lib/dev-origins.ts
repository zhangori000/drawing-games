export interface InterfaceAddress {
  readonly address: string
  readonly family: string | number
}

export type NetworkInterfaces = Readonly<
  Record<string, readonly InterfaceAddress[] | undefined>
>

export function devOrigins(
  interfaces: NetworkInterfaces,
  machineName: string,
): string[] {
  const hosts = new Set<string>(['127.0.0.1', '[::1]'])
  for (const entries of Object.values(interfaces)) {
    for (const { address, family } of entries ?? []) {
      if (family === 'IPv4' || family === 4) hosts.add(address)
      else if (!address.includes('%')) hosts.add(`[${address.toLowerCase()}]`)
    }
  }
  const name = machineName.trim().toLowerCase()
  if (name.length > 0) {
    hosts.add(name)
    if (!name.endsWith('.local')) hosts.add(`${name}.local`)
  }
  return [...hosts]
}
