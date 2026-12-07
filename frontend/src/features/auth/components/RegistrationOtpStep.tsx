import { Button } from '@/components/ui/Button'
import { OtpVerificationStep } from './OtpVerificationStep'
import { useOtpStep, type RegisterOtpProfile } from '../hooks/useOtpStep'
import { OTP_PURPOSE, type SendOtpResponse } from '../types/auth.types'

interface RegistrationOtpStepProps {
  email: string
  otpMeta: SendOtpResponse
  registerProfile: RegisterOtpProfile
  showDevHint?: boolean
  onBack?: () => void
  onVerified: (token: string) => void
}

export function RegistrationOtpStep({
  email,
  otpMeta,
  registerProfile,
  onVerified,
  showDevHint = false,
  onBack,
}: RegistrationOtpStepProps) {
  const otpState = useOtpStep({
    email,
    purpose: OTP_PURPOSE.Register,
    initialOtpMeta: otpMeta,
    registerProfile,
    onVerified,
  })

  return (
    <>
      <OtpVerificationStep
        {...otpState}
        email={email}
        devOtpHint={showDevHint ? otpState.devOtpHint : undefined}
        onOtpChange={otpState.handleOtpChange}
        onVerify={otpState.handleVerify}
        onResend={otpState.handleResend}
      />
      {onBack && (
        <Button variant="secondary" disabled={otpState.isVerifying || otpState.isResending} onClick={onBack}>
          Sửa thông tin học viên
        </Button>
      )}
    </>
  )
}
