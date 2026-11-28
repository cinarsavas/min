/* Min+ isolated workspaces: a task can get its own cookie jar, so you can be logged into two accounts at once */

const webviews = require('webviews.js')
const ui = require('plus/ui.js')

const workspaces = {
  partitionFor: function (task) {
    return task && task.plusIsolated ? 'persist:ws-' + task.id : 'persist:webcontent'
  },
  toggleIsolation: function () {
    const task = tasks.getSelected()
    const isolated = !task.plusIsolated
    tasks.update(task.id, { plusIsolated: isolated })
    // recreate the task's pages in the new session
    task.tabs.forEach(function (tab) {
      if (tab.hasWebContents) webviews.destroy(tab.id)
    })
    require('browserUI.js').switchToTab(task.tabs.getSelected())
    workspaces.updateIndicator()
    ui.toast(isolated ? 'This task now has its own cookies & logins' : 'This task shares cookies again', 'carbon:' + (isolated ? 'locked' : 'unlocked'), 2800)
  },
  updateIndicator: function () {
    const task = tasks.getSelected()
    document.body.classList.toggle('plus-task-isolated', !!(task && task.plusIsolated))
  },
  initialize: function () {
    tasks.on('task-selected', workspaces.updateIndicator)
    tasks.on('task-updated', workspaces.updateIndicator)
    workspaces.updateIndicator()
  }
}

module.exports = workspaces
