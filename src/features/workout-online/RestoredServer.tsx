import { useState } from 'react'
import { NoticeButton } from '../../components/common-ui/NoticeButton.tsx'
import { StatusNotice } from '../../components/ui.tsx'
import { useConfirmation } from '../../components/useConfirmation.tsx'

/** The only way forward after the server was restored to an earlier point than this device. */
export function RestoredServer({ busy, onAdopt }: { busy: boolean; onAdopt: () => Promise<boolean> }) {
  const [confirm, dialog] = useConfirmation()
  const [failed, setFailed] = useState(false)
  const [pending, setPending] = useState(false)
  return <>
    <p className="muted small">서버의 기록이 이 기기보다 이전 상태예요.<br />서버에 저장된 기록으로 다시 시작할 수 있어요.</p>
    <NoticeButton pending={pending || busy} onClick={async () => {
      setFailed(false)
      if (!await confirm({ title: '이 기기의 기록을 지울까요?',
        description: '서버에 저장된 운동 기록은 그대로예요. 이 기기에만 남아 있는 운동과 메모는 지워지고 되돌릴 수 없어요.',
        confirmLabel: '지우고 계속', destructive: true })) return
      setPending(true)
      try { setFailed(!await onAdopt()) }
      catch { setFailed(true) }
      finally { setPending(false) }
    }}>기록 지우고 계속</NoticeButton>
    {failed && <StatusNotice error>기기의 기록을 지우지 못했어요. 연결을 확인하고 다시 시도해 주세요.</StatusNotice>}
    {dialog}
  </>
}
