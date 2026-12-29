import { WhatTheyCanDo } from "./WhatTheyCanDo";

export default async function Page({ params }: { params: Promise<{ personId: string }> }) {
  return <WhatTheyCanDo personId={(await params).personId} />;
}
