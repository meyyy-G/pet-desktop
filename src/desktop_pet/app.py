import sys

from PySide6.QtGui import QIcon
from PySide6.QtWidgets import QApplication, QMenu, QSystemTrayIcon

from .data_migration import migrate_legacy_data
from .paths import APP_ICON_FILE
from .pet.pet_window import PetWindow
from .single_instance import SingleInstanceCoordinator


def main() -> int:
    app = QApplication(sys.argv)
    app.setApplicationName("DesktopPet")
    app.setWindowIcon(QIcon(str(APP_ICON_FILE)))
    app.setQuitOnLastWindowClosed(False)

    instance = SingleInstanceCoordinator(parent=app)
    if not instance.try_acquire():
        instance.notify_existing(timeout_ms=1500)
        return 0

    if not instance.listen():
        instance.close()
        return 1

    migrate_legacy_data()

    window = PetWindow()
    window.show()
    instance.activation_requested.connect(window._open_diary_window)

    tray_icon = None
    tray_menu = None

    if QSystemTrayIcon.isSystemTrayAvailable():
        tray_menu = QMenu()
        open_diary_action = tray_menu.addAction("打开今日手帐")
        open_diary_action.triggered.connect(window._open_diary_window)
        tray_menu.addSeparator()
        quit_action = tray_menu.addAction("退出")
        quit_action.triggered.connect(window._quit_app)

        tray_icon = QSystemTrayIcon(app.windowIcon(), app)
        tray_icon.setToolTip("DesktopPet")
        tray_icon.setContextMenu(tray_menu)
        tray_icon.activated.connect(
            lambda reason: window._open_diary_window()
            if reason == QSystemTrayIcon.ActivationReason.DoubleClick
            else None
        )
        tray_icon.show()

    def cleanup_tray_icon() -> None:
        """Explicitly unregister the icon before Windows destroys the app."""
        if tray_icon is None:
            return

        tray_icon.hide()
        tray_icon.setContextMenu(None)
        tray_icon.deleteLater()

    app.aboutToQuit.connect(cleanup_tray_icon)
    app.aboutToQuit.connect(instance.close)

    return app.exec()


if __name__ == "__main__":
    raise SystemExit(main())
