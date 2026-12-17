from pathlib import Path

from PySide6.QtCore import QDir, QLockFile, QObject, Signal
from PySide6.QtNetwork import QLocalServer, QLocalSocket


INSTANCE_SERVER_NAME = "PetDesktop.meyyy-G.single-instance.v1"


class SingleInstanceCoordinator(QObject):
    """Coordinate launches through a local, user-session-only Qt channel."""

    activation_requested = Signal()

    def __init__(self, server_name: str = INSTANCE_SERVER_NAME, parent=None):
        super().__init__(parent)
        self.server_name = server_name
        lock_path = Path(QDir.tempPath()) / f"{server_name}.lock"
        self.lock = QLockFile(str(lock_path))
        self.server = QLocalServer(self)
        self.server.newConnection.connect(self._accept_connections)

    def try_acquire(self) -> bool:
        """Acquire the cross-process lock without blocking the new launch."""
        return self.lock.tryLock(0)

    def notify_existing(self, timeout_ms: int = 500) -> bool:
        """Notify a running instance, returning False when none is listening."""
        socket = QLocalSocket()
        socket.connectToServer(self.server_name)
        if not socket.waitForConnected(timeout_ms):
            return False

        socket.write(b"activate")
        socket.flush()
        socket.waitForBytesWritten(timeout_ms)
        socket.disconnectFromServer()
        return True

    def listen(self) -> bool:
        if self.server.listen(self.server_name):
            return True

        # A crashed process can leave a Unix socket endpoint behind.  This is
        # safe only after this process owns the exclusive instance lock.
        QLocalServer.removeServer(self.server_name)
        return self.server.listen(self.server_name)

    def close(self) -> None:
        self.server.close()
        if self.lock.isLocked():
            self.lock.unlock()

    def _accept_connections(self) -> None:
        while self.server.hasPendingConnections():
            connection = self.server.nextPendingConnection()
            if connection is None:
                continue
            connection.readAll()
            connection.disconnectFromServer()
            connection.deleteLater()
            self.activation_requested.emit()
