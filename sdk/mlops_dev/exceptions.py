"""mlops-dev exceptions"""

class MLOpsError(Exception):
    """Base SDK exception."""

class AuthenticationError(MLOpsError):
    """Invalid or missing API key."""

class DeviceNotFoundError(MLOpsError):
    """Device not found in fleet."""

class ModelNotFoundError(MLOpsError):
    """Model or version not found."""

class DeploymentError(MLOpsError):
    """Deployment failed or was rejected."""

class DeploymentGateFailure(DeploymentError):
    """Staged deployment halted or rolled back due to a health gate breach."""

class ModelIntegrityError(MLOpsError):
    """Model checksum, file size, or Ed25519 signature verification failed."""

class DeviceLimitExceeded(MLOpsError):
    """Account subscription tier hardware device quota exceeded."""

class RateLimitError(MLOpsError):
    """API rate limit exceeded."""

class NetworkError(MLOpsError):
    """Network/connectivity error."""

class DeviceUnreachable(NetworkError):
    """Target edge device is offline or unreachable."""

